import type { SupportedLanguage } from './darija-processor.service';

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
