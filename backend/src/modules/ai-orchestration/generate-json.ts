import type { AnswerCache } from './answer-cache';
import type { LlmGenerateOptions, LlmProvider } from './ai-providers.interface';

const MAX_ATTEMPTS = 2;

function parseObject(raw: string): Record<string, unknown> | null {
  for (const candidate of [raw, raw.match(/\{[\s\S]*\}/)?.[0]]) {
    if (!candidate) continue;
    try {
      const value: unknown = JSON.parse(candidate);
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        return value as Record<string, unknown>;
      }
    } catch {
      // Texte autour du JSON, ou reponse coupee : essai suivant.
    }
  }
  return null;
}

type Script = 'latin' | 'arabic';

interface GenerateJsonOptions {
  /** Sans lui, rien n'est garde : c'est le cas des documents des usagers. */
  cache?: AnswerCache;
  /** Ecriture attendue : une reponse dans l'autre est redemandee. */
  script?: Script;
}

const ARABIC_LETTER = /[\u0600-\u06FF]/;
/** Une phrase, pas un sigle ni un mot francais isole. */
const LATIN_PHRASE = /(?:[A-Za-zÀ-ÿ'’-]{2,}\s+){2}[A-Za-zÀ-ÿ'’-]{2,}/;
/** Repris tels quels du document : ils peuvent rester en francais. */
const QUOTED_FIELDS = new Set(['organization', 'term']);

const REMINDERS: Record<Script, string> = {
  latin:
    'Ta reponse contient des lettres arabes. Refais le meme JSON entierement en lettres latines.',
  arabic:
    'Ta reponse contient des phrases en francais. Refais le meme JSON en traduisant tous les textes, listes comprises, en lettres arabes.',
};

function allTexts(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, item]) =>
    QUOTED_FIELDS.has(key) ? [] : allTexts(item),
  );
}

function isInScript(value: unknown, script: Script): boolean {
  if (script === 'latin') return !ARABIC_LETTER.test(JSON.stringify(value));
  return allTexts(value).every(
    (item) => ARABIC_LETTER.test(item) || !LATIN_PHRASE.test(item),
  );
}

/**
 * Demande un objet JSON. Une reponse illisible, ou qui melange les ecritures,
 * est redemandee une fois ; a defaut de mieux, la reponse melangee est gardee.
 */
export async function generateJson(
  llm: LlmProvider,
  messages: LlmGenerateOptions['messages'],
  { cache, script }: GenerateJsonOptions = {},
): Promise<Record<string, unknown> | null> {
  const known = cache?.get(messages);
  if (known) return known;
  let mixed: Record<string, unknown> | null = null;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const parsed = parseObject(
      await llm.generate({
        jsonMode: true,
        messages:
          mixed && script
            ? [...messages, { role: 'user', content: REMINDERS[script] }]
            : messages,
      }),
    );
    if (!parsed) continue;
    if (script && !isInScript(parsed, script)) {
      mixed = parsed;
      continue;
    }
    cache?.set(messages, parsed);
    return parsed;
  }
  return mixed;
}

/** Ecriture imposee par la langue de la reponse ; le francais n'en a pas besoin. */
export function expectedScript(lang: string): Script | undefined {
  if (lang === 'darija_arabizi') return 'latin';
  return lang === 'ar' || lang === 'darija_ar' ? 'arabic' : undefined;
}

export function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value : undefined;
}

/** Textes non vides, sans doublon. */
export function textList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const texts = value.map(text).filter((item) => item !== undefined);
  return [...new Set(texts)];
}
