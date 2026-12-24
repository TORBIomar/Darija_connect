export interface PiiCheckResult {
  hasSensitiveData: boolean;
  detectedTypes: string[];
  sanitizedText: string;
}

const PATTERNS: Array<{ type: string; regex: RegExp; placeholder: string }> = [
  {
    type: 'CIN',
    regex: /\b[A-Za-z]{1,2}\d{4,7}\b/g,
    placeholder: '[CIN_MASQUEE]',
  },
  {
    type: 'PHONE',
    regex: /(?:\+212|0)[5-7][\s.-]?\d{2}[\s.-]?\d{2}[\s.-]?\d{2}[\s.-]?\d{2}/g,
    placeholder: '[TELEPHONE_MASQUE]',
  },
  {
    type: 'EMAIL',
    regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    placeholder: '[EMAIL_MASQUE]',
  },
  {
    type: 'RIB',
    regex: /\b(?:\d[\s-]?){24}\b/g,
    placeholder: '[RIB_MASQUE]',
  },
];

export function inspectAndSanitizePii(input: string): PiiCheckResult {
  const detectedTypes: string[] = [];
  let sanitizedText = input;

  for (const rule of PATTERNS) {
    rule.regex.lastIndex = 0;
    if (rule.regex.test(sanitizedText)) {
      detectedTypes.push(rule.type);
      rule.regex.lastIndex = 0;
      sanitizedText = sanitizedText.replace(rule.regex, rule.placeholder);
    }
    rule.regex.lastIndex = 0;
  }

  return {
    hasSensitiveData: detectedTypes.length > 0,
    detectedTypes,
    sanitizedText,
  };
}