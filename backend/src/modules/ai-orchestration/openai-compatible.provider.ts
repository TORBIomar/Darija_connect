import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AiUnavailableException } from './ai-unavailable.exception';
import type {
  EmbeddingProvider,
  LlmGenerateOptions,
  LlmProvider,
} from './ai-providers.interface';

const RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504]);

/** Sans reponse apres ce delai, le modele suivant part aussi : le premier gagne. */
const NEXT_MODEL_AFTER_MS = 6_000;
/** Temps total accorde a une reponse, tous modeles compris. */
const DEADLINE_MS = 45_000;
const MAX_ATTEMPTS_PER_MODEL = 4;
const RETRY_PAUSE_MS = 1_500;
/** Duree pendant laquelle un modele sature, ou sans quota, passe en dernier. */
const BUSY_MS = 60_000;
const NO_QUOTA_MS = 10 * 60_000;

/** Cle refusee : aucun autre modele ne repondrait mieux. */
class ProviderRefusal extends AiUnavailableException {}

interface Outcome {
  model: string;
  content?: string;
  error?: unknown;
}

function describe(error: unknown): string {
  if (error instanceof AiUnavailableException) return error.detail;
  return error instanceof Error ? error.message : String(error);
}

/** Le premier resultat, ou rien si le delai passe avant. */
async function firstOf<T>(
  results: Promise<T>[],
  ms: number,
): Promise<T | undefined> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<undefined>((resolve) => {
    timer = setTimeout(() => resolve(undefined), Math.max(0, ms));
  });
  try {
    return await Promise.race([...results, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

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
  cancel?: AbortSignal,
): Promise<Response> {
  let lastError = 'Erreur reseau inconnue.';
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers,
        body,
        signal: cancel
          ? AbortSignal.any([AbortSignal.timeout(timeoutMs), cancel])
          : AbortSignal.timeout(timeoutMs),
      });
      if (response.ok) return response;

      const errorText = (await response.text()).slice(0, 220);
      lastError = `Erreur fournisseur ${label} (${response.status}) : ${errorText}`;
      if (response.status === 401 || response.status === 403) {
        throw new ProviderRefusal(lastError);
      }
      if (!RETRYABLE_STATUSES.has(response.status) || attempt === maxAttempts) {
        throw new AiUnavailableException(lastError);
      }
    } catch (err) {
      if (err instanceof AiUnavailableException) throw err;
      const message = err instanceof Error ? err.message : String(err);
      lastError = `Echec connexion fournisseur ${label} : ${message}`;
      if (attempt === maxAttempts) {
        throw new AiUnavailableException(lastError);
      }
    }
    await sleep(600 * Math.pow(2, attempt - 1));
  }
  throw new AiUnavailableException(lastError);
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
      throw new AiUnavailableException(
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

    return this.race(`${baseUrl}/chat/completions`, headers, body, model);
  }

  /**
   * Interroge les modeles dans l'ordre. Le suivant part des qu'un modele echoue
   * ou tarde, sans abandonner celui qui tarde ; la premiere reponse est gardee.
   * Un modele sature reprend sa place dans la file apres une courte pause.
   */
  private async race(
    url: string,
    headers: Record<string, string>,
    body: Record<string, unknown>,
    main: string,
  ): Promise<string> {
    const deadline = Date.now() + DEADLINE_MS;
    const stop = new AbortController();
    const pending = new Map<string, Promise<Outcome>>();
    const queue = this.orderedModels(main).map((model) => ({
      model,
      attempt: 1,
      notBefore: 0,
    }));
    const attempts = new Map<string, number>();
    let nextStart = 0;
    let lastError = 'Aucun modele disponible.';

    try {
      while (queue.length > 0 || pending.size > 0) {
        const now = Date.now();
        if (now >= deadline) {
          lastError = `Delai depasse. ${lastError}`;
          break;
        }
        queue.sort((a, b) => a.notBefore - b.notBefore);
        const next = queue[0];
        const startAt = next ? Math.max(nextStart, next.notBefore) : deadline;
        if (next && startAt <= now) {
          queue.shift();
          attempts.set(next.model, next.attempt);
          pending.set(
            next.model,
            this.request(
              url,
              headers,
              { model: next.model, ...body },
              stop.signal,
            )
              .then((content): Outcome => ({ model: next.model, content }))
              .catch((error: unknown): Outcome => ({
                model: next.model,
                error,
              })),
          );
          nextStart = now + NEXT_MODEL_AFTER_MS;
          continue;
        }

        const outcome = await firstOf(
          [...pending.values()],
          Math.min(startAt, deadline) - now,
        );
        if (!outcome) continue;
        pending.delete(outcome.model);
        if (outcome.content !== undefined) return outcome.content;
        if (outcome.error instanceof ProviderRefusal) throw outcome.error;

        lastError = describe(outcome.error);
        const noQuota = lastError.includes('(429)');
        this.setAside(outcome.model, noQuota ? NO_QUOTA_MS : BUSY_MS);
        nextStart = Date.now();
        const attempt = attempts.get(outcome.model) ?? 1;
        if (!noQuota && attempt < MAX_ATTEMPTS_PER_MODEL) {
          queue.push({
            model: outcome.model,
            attempt: attempt + 1,
            notBefore: Date.now() + RETRY_PAUSE_MS * attempt,
          });
        }
      }
      throw new AiUnavailableException(lastError);
    } finally {
      // Les modeles encore en attente ont ete trop lents.
      for (const slow of pending.keys()) this.setAside(slow, BUSY_MS);
      stop.abort();
    }
  }

  private setAside(model: string, duration: number): void {
    this.logger.warn(`${model} indisponible.`);
    this.unavailableUntil.set(model, Date.now() + duration);
  }

  /** Les modeles recemment en panne passent apres les autres. */
  private orderedModels(main: string): string[] {
    const fallbacks = (this.config.get<string>('LLM_FALLBACK_MODELS') ?? '')
      .split(',')
      .map((name) => name.trim())
      .filter(Boolean);
    const all = [...new Set([main, ...fallbacks])];
    const isBusy = (name: string) =>
      (this.unavailableUntil.get(name) ?? 0) > Date.now();
    return [...all.filter((m) => !isBusy(m)), ...all.filter(isBusy)];
  }

  private async request(
    url: string,
    headers: Record<string, string>,
    body: Record<string, unknown>,
    signal: AbortSignal,
  ): Promise<string> {
    const response = await postJsonWithRetry(
      url,
      headers,
      JSON.stringify(body),
      DEADLINE_MS,
      'LLM',
      1,
      signal,
    );
    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content;
    if (!content) throw new AiUnavailableException('Reponse LLM vide.');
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
      throw new AiUnavailableException(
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
        throw new AiUnavailableException(
          `Dimension d'embedding recue (${vec.length}) differente de EMBEDDING_DIMENSION (${this.dimensions}).`,
        );
      }
    }
    return vectors;
  }
}
