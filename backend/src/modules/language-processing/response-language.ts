import type { SupportedLanguage } from './darija-processor.service';
import { replyLanguage, type ReplyLanguage } from './system-messages';

export type TextDirection = 'ltr' | 'rtl';

/** Langue de reponse : le choix de l'usager, sinon la langue detectee. */
export function resolveLanguage(
  detected: SupportedLanguage,
  preferred?: string,
): SupportedLanguage {
  return preferred && preferred !== 'auto'
    ? (preferred as SupportedLanguage)
    : detected;
}

export function usesArabicScript(lang: string): boolean {
  return lang === 'ar' || lang === 'darija_ar';
}

const LANGUAGE_RULES: Record<ReplyLanguage, string> = {
  fr: 'en francais simple',
  ar: 'en arabe standard simple',
  darija_ar:
    'en darija marocaine naturelle, en lettres arabes simples, pas en arabe standard',
  darija_arabizi:
    'en darija marocaine ecrite uniquement en lettres latines et chiffres (3, 7, 9), comme dans un SMS : « khassk tjib », « m3ak », « lwra9 ». Aucune lettre arabe. Garde en francais les noms de pieces (carte nationale, justificatif de domicile)',
};

/** Consigne donnee au modele : le seul code de langue lui fait melanger les ecritures. */
export function languageRule(lang: SupportedLanguage): string {
  return `Redige tous les textes ${LANGUAGE_RULES[replyLanguage(lang)]}.`;
}

/**
 * L'arabizi et les textes mixtes peuvent recevoir une reponse dans l'une ou
 * l'autre ecriture : la direction suit alors l'ecriture dominante du texte.
 */
export function textDirection(
  lang: string | null | undefined,
  text: string,
): TextDirection {
  if (lang && usesArabicScript(lang)) return 'rtl';
  if (lang === 'fr') return 'ltr';
  const arabic = text.match(/[\u0600-\u06FF]/g)?.length ?? 0;
  const latin = text.match(/[A-Za-z\u00C0-\u024F]/g)?.length ?? 0;
  return arabic > latin ? 'rtl' : 'ltr';
}
