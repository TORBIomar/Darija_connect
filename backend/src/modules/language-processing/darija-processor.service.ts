import { Injectable } from '@nestjs/common';
import { detectSmallTalk, type SmallTalk } from './small-talk';

export type SupportedLanguage =
  | 'darija_ar'
  | 'darija_arabizi'
  | 'ar'
  | 'fr'
  | 'mixed';

export interface LanguageAnalysis {
  originalQuery: string;
  detectedLang: SupportedLanguage;
  direction: 'rtl' | 'ltr';
  normalizedQuery: string;
  searchQueries: string[];
  expandedTerms: string[];
  isOutOfScopeCandidate: boolean;
  /** Salutation ou remerciement seul : rien a chercher dans les sources. */
  smallTalk: SmallTalk | null;
}

const DARIJA_AR_MARKERS = [
  "\u0628\u063A\u064A\u062A",
  "\u0643\u064A\u0641\u0627\u0634",
  "\u0634\u062D\u0627\u0644",
  "\u0641\u064A\u0646",
  "\u0648\u0627\u0634",
  "\u062E\u0627\u0635\u0646\u064A",
  "\u062E\u0627\u0633\u0646\u064A",
  "\u0627\u0644\u0648\u0631\u064A\u0642\u0627\u062A",
  "\u0627\u0644\u0648\u0631\u0627\u0642",
  "\u062F\u064A\u0627\u0644",
  "\u0639\u0627\u0641\u0627\u0643",
  "\u062F\u0627\u0628\u0627",
  "\u0634\u0646\u0648",
  "\u0634\u0643\u0648\u0646",
  "\u0645\u0646\u064A\u0646",
  "\u0646\u062E\u0631\u062C",
  "\u0646\u0635\u0627\u0648\u0628",
  "\u0646\u062F\u064A\u0631",
  "\u0644\u064A\u0627",
  "\u062F\u064A\u0627\u0644\u064A",
  "\u0641\u0627\u0634",
];

const ARABIZI_MARKERS = [
  'bghit',
  'kifach',
  'kifash',
  'ch7al',
  'sh7al',
  'chhal',
  'fin',
  'wach',
  'wash',
  'khassni',
  'khasni',
  'lwra9',
  'wra9',
  'dyal',
  '3afak',
  'chnou',
  'chno',
  'machi',
  'nkhrj',
  'nsawb',
  'chahadat',
  '3a9d',
  'bita9a',
  'l7ala',
  'lmadaniya',
  'sokna',
  'zdiyad',
];

const DOMAIN_EXPANSION_DICT: Array<{ triggers: string[]; expansions: string[] }> = [
  {
    triggers: [
      "\u0639\u0642\u062F \u0627\u0632\u062F\u064A\u0627\u062F",
      "\u0639\u0642\u062F \u0627\u0644\u0627\u0632\u062F\u064A\u0627\u062F",
      "\u0639\u0642\u062F \u0632\u062F\u064A\u0627\u062F",
      '3a9d zdiyad',
      'akd izdiyad',
      'acte de naissance',
      'acte naissance',
      "\u0646\u0633\u062E\u0629 \u0643\u0627\u0645\u0644\u0629",
      'copie integrale',
      "copie int\u00E9grale",
    ],
    expansions: [
      'acte de naissance',
      "copie int\u00E9grale",
      "\u00E9tat civil",
      "\u0639\u0642\u062F \u0627\u0644\u0627\u0632\u062F\u064A\u0627\u062F",
      "\u0627\u0644\u062D\u0627\u0644\u0629 \u0627\u0644\u0645\u062F\u0646\u064A\u0629",
      'watiqa',
    ],
  },
  {
    triggers: [
      "\u0634\u0647\u0627\u062F\u0629 \u0627\u0644\u0633\u0643\u0646\u0649",
      "\u0634\u0647\u0627\u062F\u0629 \u0633\u0643\u0646\u0649",
      'chahadat sokna',
      'shahadat sokna',
      'sokna',
      'certificat de residence',
      "certificat de r\u00E9sidence",
      'certificat residence',
    ],
    expansions: [
      "certificat de r\u00E9sidence",
      "\u0634\u0647\u0627\u062F\u0629 \u0627\u0644\u0633\u0643\u0646\u0649",
      "autorit\u00E9 locale",
      'arrondissement',
      "\u0627\u0644\u0633\u0644\u0637\u0629 \u0627\u0644\u0645\u062D\u0644\u064A\u0629",
    ],
  },
  {
    triggers: [
      "\u0627\u0644\u062D\u0627\u0644\u0629 \u0627\u0644\u0645\u062F\u0646\u064A\u0629",
      'l7ala lmadaniya',
      'hala madaniya',
      'livret de famille',
      'livret famille',
      "\u0643\u0646\u0627\u0634 \u0627\u0644\u062D\u0627\u0644\u0629 \u0627\u0644\u0645\u062F\u0646\u064A\u0629",
    ],
    expansions: [
      "\u00E9tat civil",
      'livret de famille',
      "\u0627\u0644\u062D\u0627\u0644\u0629 \u0627\u0644\u0645\u062F\u0646\u064A\u0629",
      'commune',
    ],
  },
  {
    triggers: [
      "\u062A\u0635\u062D\u064A\u062D \u0627\u0644\u0625\u0645\u0636\u0627\u0621",
      "\u062A\u0635\u062D\u064A\u062D \u0627\u0644\u0627\u0645\u0636\u0627\u0621",
      'egalisation',
      "l\u00E9galisation",
      'legalisation',
      "\u0644\u064A\u063A\u0627\u0644\u064A\u0632\u0627\u0633\u064A\u0648\u0646",
      'tashih imda',
      'signature',
    ],
    expansions: [
      "l\u00E9galisation de signature",
      "\u062A\u0635\u062D\u064A\u062D \u0627\u0644\u0625\u0645\u0636\u0627\u0621",
      'copie conforme',
      'arrondissement',
    ],
  },
  {
    triggers: [
      "\u0627\u0644\u0628\u0637\u0627\u0642\u0629 \u0627\u0644\u0648\u0637\u0646\u064A\u0629",
      'bita9a wataniya',
      'carte nationale',
      'cnie',
      "\u0644\u0627\u0643\u0627\u0631\u0637",
      'la carte',
    ],
    expansions: [
      "carte nationale identit\u00E9 \u00E9lectronique",
      'CNIE',
      "\u0627\u0644\u0628\u0637\u0627\u0642\u0629 \u0627\u0644\u0648\u0637\u0646\u064A\u0629 \u0644\u0644\u062A\u0639\u0631\u064A\u0641 \u0627\u0644\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A\u0629",
    ],
  },
  {
    triggers: ["\u0628\u0627\u0633\u0628\u0648\u0631", 'passeport', "\u062C\u0648\u0627\u0632 \u0627\u0644\u0633\u0641\u0631", 'paspor'],
    expansions: [
      "passeport biom\u00E9trique",
      "\u062C\u0648\u0627\u0632 \u0627\u0644\u0633\u0641\u0631 \u0627\u0644\u0628\u064A\u0648\u0645\u062A\u0631\u064A",
    ],
  },
  {
    triggers: ["\u0634\u0643\u0627\u064A\u0629", 'chikaya', "r\u00E9clamation", 'reclamation', "\u062A\u0638\u0644\u0645"],
    expansions: [
      "r\u00E9clamation administrative",
      "\u0634\u0643\u0627\u064A\u0629",
      "portail national des r\u00E9clamations",
      'chikaya',
    ],
  },
];

const OUT_OF_SCOPE_LATIN_REGEX =
  /\b(m\u00E9t\u00E9o|meteo|recette|couscous|football|match|barca|raja|wydad|crypto|bitcoin|devoir|python|java\s+code|horoscope)\b/i;

const OUT_OF_SCOPE_AR_REGEX =
  /(?:^|[\s.,!?\u061F])(\u0637\u0642\u0633|\u0648\u0635\u0641\u0629|\u0645\u0628\u0627\u0631\u0627\u0629|\u0627\u0644\u0637\u0642\u0633)(?=$|[\s.,!?\u061F])/;

@Injectable()
export class DarijaProcessorService {
  analyze(rawInput: string): LanguageAnalysis {
    const originalQuery = rawInput.trim().replace(/[\u200B-\u200D\uFEFF]/g, '');
    const lower = originalQuery.toLowerCase();

    const arabicCount = (originalQuery.match(/[\u0600-\u06FF]/g) ?? []).length;
    const latinWords = lower.match(/[a-z0-9]+/g) ?? [];
    const latinAlphaWords = latinWords.filter((w) => /[a-z]/.test(w));

    const hasDarijaArMarker = DARIJA_AR_MARKERS.some((m) =>
      originalQuery.includes(m),
    );
    const hasArabiziMarker = ARABIZI_MARKERS.some((m) =>
      new RegExp(`(^|[^a-z0-9])${m}([^a-z0-9]|$)`).test(lower),
    );
    const hasInlineArabiziDigits = latinAlphaWords.some((w) =>
      /[a-z][235789]|[235789][a-z]/.test(w),
    );

    let detectedLang: SupportedLanguage = 'fr';
    if (arabicCount > 0 && latinAlphaWords.length >= 2) {
      detectedLang = 'mixed';
    } else if (arabicCount > 0) {
      detectedLang = hasDarijaArMarker ? 'darija_ar' : 'ar';
    } else if (hasArabiziMarker || hasInlineArabiziDigits) {
      detectedLang = 'darija_arabizi';
    } else {
      detectedLang = 'fr';
    }

    const smallTalk = detectSmallTalk(originalQuery);
    if (smallTalk) detectedLang = smallTalk.lang;

    const normalizedArabic = this.normalizeArabic(originalQuery);
    const transliterated =
      detectedLang === 'darija_arabizi' || detectedLang === 'mixed'
        ? this.transliterateArabiziTokens(normalizedArabic)
        : normalizedArabic;

    const expandedTerms = this.collectDomainExpansions(lower, normalizedArabic);
    const searchQueries = Array.from(
      new Set(
        [
          normalizedArabic,
          transliterated,
          expandedTerms.length > 0 ? expandedTerms.join(' ') : '',
        ].filter((q) => q.trim().length > 0),
      ),
    );

    const isOutOfScopeCandidate =
      (OUT_OF_SCOPE_LATIN_REGEX.test(lower) ||
        OUT_OF_SCOPE_AR_REGEX.test(normalizedArabic)) &&
      expandedTerms.length === 0;

    return {
      originalQuery,
      detectedLang,
      direction:
        detectedLang === 'ar' || detectedLang === 'darija_ar' ? 'rtl' : 'ltr',
      normalizedQuery: normalizedArabic,
      searchQueries,
      expandedTerms,
      isOutOfScopeCandidate,
      smallTalk: smallTalk?.kind ?? null,
    };
  }

  normalizeArabic(text: string): string {
    return text
      .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
      .replace(/[\u0623\u0625\u0622\u0671]/g, "\u0627")
      .replace(/\u0649/g, "\u064A")
      .replace(/[\u0763\u06AD\u06AF]/g, "\u0643")
      .replace(/\u06A4/g, "\u0641")
      .replace(/\u067E/g, "\u0628")
      .replace(/(.)\1{2,}/g, '$1$1')
      .replace(/\s+/g, ' ')
      .trim();
  }

  transliterateArabiziTokens(text: string): string {
    return text
      .split(/\s+/)
      .map((token) => {
        if (!/[a-zA-Z]/.test(token)) return token;
        if (/^\d+$/.test(token)) return token;
        return token
          .toLowerCase()
          .replace(/kh|5/g, "\u062E")
          .replace(/gh/g, "\u063A")
          .replace(/ch|sh/g, "\u0634")
          .replace(/3/g, "\u0639")
          .replace(/7/g, "\u062D")
          .replace(/9/g, "\u0642")
          .replace(/2/g, "\u0621");
      })
      .join(' ');
  }

  buildSafeOrTsQuery(text: string): string {
    const stopwords = new Set([
      'de',
      'la',
      'le',
      'les',
      'des',
      'du',
      'un',
      'une',
      'et',
      'ou',
      'en',
      'pour',
      'dans',
      'est',
      'que',
      'qui',
      'sur',
      'par',
      'avec',
      'comment',
      'quels',
      'quelles',
      "\u0645\u0627",
      "\u0647\u064A",
      "\u0647\u0648",
      "\u0641\u064A",
      "\u0645\u0646",
      "\u0639\u0644\u0649",
      "\u0627\u0644\u0649",
      "\u062F\u064A\u0627\u0644",
    ]);
    const tokens = (text.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? []).filter(
      (t) => !stopwords.has(t),
    );
    const unique = Array.from(new Set(tokens)).slice(0, 24);
    return unique.join(' | ');
  }

  private collectDomainExpansions(lower: string, normalizedAr: string): string[] {
    const terms = new Set<string>();
    for (const entry of DOMAIN_EXPANSION_DICT) {
      const matched = entry.triggers.some(
        (t) =>
          lower.includes(t.toLowerCase()) ||
          normalizedAr.includes(this.normalizeArabic(t)),
      );
      if (matched) {
        for (const exp of entry.expansions) terms.add(exp);
      }
    }
    return Array.from(terms);
  }
}