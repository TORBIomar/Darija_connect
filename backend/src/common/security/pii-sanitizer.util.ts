export interface PiiCheckResult {
  hasSensitiveData: boolean;
  detectedTypes: string[];
  sanitizedText: string;
}

interface PiiPattern {
  type: string;
  regex: RegExp;
  placeholder: string;
  /** Controle supplementaire quand la forme seule ne suffit pas. */
  valid?: (match: string) => boolean;
}

/** Cle de Luhn : distingue une carte bancaire d'un numero de dossier. */
function isCardNumber(match: string): boolean {
  const digits = Array.from(match.replace(/\D/g, ''), Number).reverse();
  const sum = digits.reduce((total, digit, i) => {
    const value = i % 2 === 1 ? digit * 2 : digit;
    return total + (value > 9 ? value - 9 : value);
  }, 0);
  return sum % 10 === 0;
}

/** ٠٦١٢ et ۰۶۱۲ s'ecrivent aussi 0612. */
function latinDigits(text: string): string {
  return text.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (d) =>
    String(d.charCodeAt(0) & 0xf),
  );
}

const PATTERNS: PiiPattern[] = [
  {
    type: 'CIN',
    regex: /\b[A-Za-z]{1,2}\d{4,7}\b/g,
    placeholder: '[CIN_MASQUEE]',
  },
  {
    // Lettres et chiffres separes, apres le mot CIN ou CNIE : « cin : ab 123456 ».
    type: 'CIN',
    regex: /\b(?:CIN|CNIE)\b[^\d\n]{0,12}?\b[A-Z]{1,2}[\s-]\d{5,7}\b/gi,
    placeholder: '[CIN_MASQUEE]',
  },
  {
    // Sans ce mot, majuscules seulement, hors montants, codes et boites postales.
    type: 'CIN',
    regex: /\b(?!(?:DH|BP|CP|BO|NO)\b)[A-Z]{1,2}[\s-]\d{5,7}\b/g,
    placeholder: '[CIN_MASQUEE]',
  },
  {
    // 06…, +212 6…, 00212 6… et +212 (0)6…, avec ou sans separateurs.
    type: 'PHONE',
    regex: /(?:(?:\+|00)212[\s.-]?(?:\(0\)[\s.-]?|0)?|0)[5-7](?:[\s.-]?\d{2}){4}/g,
    placeholder: '[TELEPHONE_MASQUE]',
  },
  {
    type: 'EMAIL',
    regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    placeholder: '[EMAIL_MASQUE]',
  },
  {
    type: 'RIB',
    regex: /\b(?:MA\d{2}[\s-]?)?(?:\d[\s-]?){24}\b/gi,
    placeholder: '[RIB_MASQUE]',
  },
  {
    type: 'CARTE_BANCAIRE',
    regex: /\b\d{4}([\s-]?)\d{4}\1\d{4}\1\d{4}\b/g,
    placeholder: '[CARTE_MASQUEE]',
    valid: isCardNumber,
  },
];

export function inspectAndSanitizePii(input: string): PiiCheckResult {
  const detectedTypes: string[] = [];
  let sanitizedText = latinDigits(input);

  for (const { type, regex, placeholder, valid } of PATTERNS) {
    sanitizedText = sanitizedText.replace(regex, (match) => {
      if (valid && !valid(match)) return match;
      if (!detectedTypes.includes(type)) detectedTypes.push(type);
      return placeholder;
    });
  }

  return {
    hasSensitiveData: detectedTypes.length > 0,
    detectedTypes,
    sanitizedText,
  };
}