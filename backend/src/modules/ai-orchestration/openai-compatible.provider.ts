import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  EmbeddingProvider,
  LlmGenerateOptions,
  LlmProvider,
} from './ai-providers.interface';

const RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504]);

/** Attente avant de passer au modele de secours. */
const FALLBACK_AFTER_MS = 12_000;
/** Duree pendant laquelle un modele en panne est laisse de cote. */
const COOLDOWN_MS = 5 * 60_000;

/** Cle refusee : aucun autre modele ne repondrait mieux. */
class ProviderRefusal extends ServiceUnavailableException {}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function postJsonWithRetry(
  url: string,
  headers: Record<string, string>,
  body: string,
  timeoutMs: number,
  label: string,
  maxAttempts = 3,
): Promise<Response> {
  let lastError = 'Erreur reseau inconnue.';
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers,
        body,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (response.ok) return response;

      const errorText = (await response.text()).slice(0, 220);
      lastError = `Erreur fournisseur ${label} (${response.status}) : ${errorText}`;
      if (response.status === 401 || response.status === 403) {
        throw new ProviderRefusal(lastError);
      }
      if (!RETRYABLE_STATUSES.has(response.status) || attempt === maxAttempts) {
        throw new ServiceUnavailableException(lastError);
      }
    } catch (err) {
      if (err instanceof ServiceUnavailableException) throw err;
      const message = err instanceof Error ? err.message : String(err);
      lastError = `Echec connexion fournisseur ${label} : ${message}`;
      if (attempt === maxAttempts) {
        throw new ServiceUnavailableException(lastError);
      }
    }
    await sleep(600 * Math.pow(2, attempt - 1));
  }
  throw new ServiceUnavailableException(lastError);
}

@Injectable()
export class OpenAiCompatibleLlmProvider implements LlmProvider {
  private readonly logger = new Logger(OpenAiCompatibleLlmProvider.name);
  private readonly unavailableUntil = new Map<string, number>();

  constructor(private readonly config: ConfigService) {}

  get name(): string {
    return this.config.get<string>('LLM_MODEL') ?? 'unconfigured';
  }

  async generate(options: LlmGenerateOptions): Promise<string> {
    const baseUrl = (this.config.get<string>('LLM_BASE_URL') ?? '').replace(
      /\/$/,
      '',
    );
    const apiKey = this.config.get<string>('LLM_API_KEY') ?? '';
    const model = this.config.get<string>('LLM_MODEL') ?? '';
    const allowJsonMode = this.config.get<string>('LLM_JSON_MODE') !== 'false';

    if (!baseUrl || !model) {
      throw new ServiceUnavailableException(
        'Fournisseur LLM non configure (variables LLM_BASE_URL et LLM_MODEL requises).',
      );
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

    const body: Record<string, unknown> = {
      messages: options.messages,
      // Le raisonnement du modele compte dans cette limite : trop basse, elle
      // coupe la reponse. OpenAI refuse l'ancien nom sur ses modeles recents.
      [baseUrl.startsWith('https://api.openai.com/')
        ? 'max_completion_tokens'
        : 'max_tokens']: options.maxTokens ?? 8000,
    };
    // Sans reglage, rien n'est envoye : plusieurs modeles recents refusent
    // `temperature`, et les anciens refusent `reasoning_effort`.
    const temperature = this.config.get<string>('LLM_TEMPERATURE');
    if (temperature) body.temperature = Number(temperature);
    const effort = this.config.get<string>('LLM_REASONING_EFFORT');
    if (effort) body.reasoning_effort = effort;
    if (options.jsonMode && allowJsonMode) {
      body.response_format = { type: 'json_object' };
    }

    const url = `${baseUrl}/chat/completions`;
    const models = this.availableModels(model);
    for (const candidate of models.slice(0, -1)) {
      try {
        return await this.request(
          url,
          headers,
          { model: candidate, ...body },
          1,
        );
      } catch (err) {
        if (err instanceof ProviderRefusal) throw err;
        this.unavailableUntil.set(candidate, Date.now() + COOLDOWN_MS);
        this.logger.warn(`${candidate} indisponible, modele suivant.`);
      }
    }
    const last = models[models.length - 1];
    return this.request(url, headers, { model: last, ...body });
  }

  /** Modeles a essayer, dans l'ordre. Le dernier reste toujours disponible. */
  private availableModels(main: string): string[] {
    const fallbacks = (this.config.get<string>('LLM_FALLBACK_MODELS') ?? '')
      .split(',')
      .map((name) => name.trim())
      .filter(Boolean);
    const all = [main, ...fallbacks];
    return all.filter(
      (name, i) =>
        i === all.length - 1 ||
        (this.unavailableUntil.get(name) ?? 0) <= Date.now(),
    );
  }

  private async request(
    url: string,
    headers: Record<string, string>,
    body: Record<string, unknown>,
    maxAttempts?: number,
  ): Promise<string> {
    const response = await postJsonWithRetry(
      url,
      headers,
      JSON.stringify(body),
      maxAttempts === 1 ? FALLBACK_AFTER_MS : 45_000,
      'LLM',
      maxAttempts,
    );
    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content;
    if (!content) {
      throw new ServiceUnavailableException('Reponse LLM vide.');
    }
    return content;
  }
}

@Injectable()
export class OpenAiCompatibleEmbeddingProvider implements EmbeddingProvider {
  constructor(private readonly config: ConfigService) {}

  get name(): string {
    return this.config.get<string>('EMBEDDING_MODEL') ?? 'unconfigured';
  }

  get dimensions(): number {
    return Number(this.config.get<string>('EMBEDDING_DIMENSION') ?? 1536);
  }

  async embed(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) return [];
    const baseUrl = (
      this.config.get<string>('EMBEDDING_BASE_URL') ||
      this.config.get<string>('LLM_BASE_URL') ||
      ''
    ).replace(/\/$/, '');
    const apiKey =
      this.config.get<string>('EMBEDDING_API_KEY') ||
      this.config.get<string>('LLM_API_KEY') ||
      '';
    const model = this.config.get<string>('EMBEDDING_MODEL') ?? '';

    if (!baseUrl || !model) {
      throw new ServiceUnavailableException(
        "Fournisseur d'embeddings non configure (EMBEDDING_BASE_URL et EMBEDDING_MODEL requis).",
      );
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

    const response = await postJsonWithRetry(
      `${baseUrl}/embeddings`,
      headers,
      JSON.stringify({ model, input: texts, dimensions: this.dimensions }),
      30_000,
      'embeddings',
    );

    const data = (await response.json()) as {
      data: Array<{ index: number; embedding: number[] }>;
    };
    const vectors = data.data
      .sort((a, b) => a.index - b.index)
      .map((item) => item.embedding);

    for (const vec of vectors) {
      if (vec.length !== this.dimensions) {
        throw new ServiceUnavailableException(
          `Dimension d'embedding recue (${vec.length}) differente de EMBEDDING_DIMENSION (${this.dimensions}).`,
        );
      }
    }
    return vectors;
  }
}
