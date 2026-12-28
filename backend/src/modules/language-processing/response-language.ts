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
    'en darija marocaine naturelle, en lettres arabes simples, pas en arabe standard. Traduis tout, etapes comprises : aucune phrase en francais',
  darija_arabizi:
    "en darija marocaine ecrite uniquement en lettres latines et chiffres (3, 7, 9), comme dans un SMS : « khassk tjib », « m3ak », « lwra9 ». Aucune lettre arabe. Garde en francais les noms de pieces et d'administrations, tels qu'ils sont dans la source, mais ecris les titres et les etapes en darija. Vocabulaire, a n'employer que si la source dit la meme chose : khassk = il faut, jib = apporter, 7et = deposer, khod = retirer, sir = aller a, sini = signer, 3ndek 18 3am = etre majeur, l3onwan = adresse, ch7al = combien",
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
