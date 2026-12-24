import { Transform } from 'class-transformer';

/**
 * Retire les caracteres invisibles ou invalides : PostgreSQL refuse l'octet nul,
 * et un caractere de largeur nulle peut couper un numero pour tromper le filtre
 * des donnees personnelles.
 */
export function cleanText(value: string): string {
  return value
    .replace(/(?![\t\n\r])\p{Cc}/gu, '')
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, '')
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '')
    .trim();
}

/** Nettoie un champ texte avant sa validation : des espaces seuls sont vides. */
export function CleanText(): PropertyDecorator {
  return Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? cleanText(value) : value,
  );
}
