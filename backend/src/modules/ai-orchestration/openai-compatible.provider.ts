import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  EmbeddingProvider,
  LlmGenerateOptions,
  LlmProvider,
} from './ai-providers.interface';

const RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504]);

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
      model,
      messages: options.messages,
      temperature: options.temperature ?? 0.1,
      max_tokens: options.maxTokens ?? 1000,
    };
    if (options.jsonMode && allowJsonMode) {
      body.response_format = { type: 'json_object' };
    }

    const response = await postJsonWithRetry(
      `${baseUrl}/chat/completions`,
      headers,
      JSON.stringify(body),
      45_000,
      'LLM',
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
      this.config.get<string>('EMBEDDING_BASE_URL') ??
      this.config.get<string>('LLM_BASE_URL') ??
      ''
    ).replace(/\/$/, '');
    const apiKey =
      this.config.get<string>('EMBEDDING_API_KEY') ??
      this.config.get<string>('LLM_API_KEY') ??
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
