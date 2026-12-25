import { Injectable } from '@nestjs/common';
import { detectLanguage } from './language-detection';
import { detectSmallTalk, type SmallTalk } from './small-talk';
import { isVagueRequest } from './vague-request';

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
  /** Noms des demarches reconnues : une source doit en citer un pour convenir. */
  topicNames: string[];
  /** Site ou trouver la demarche quand aucun document ne la couvre. */
  officialSite: string;
  /** Un papier est demande, sans dire lequel. */
  isVagueRequest: boolean;
  isOutOfScopeCandidate: boolean;
  /** Politesse ou demande d'aide seule : rien a chercher dans les sources. */
  smallTalk: SmallTalk | null;
}

/** Portail general, pour les demarches sans site dedie. */
const DEFAULT_OFFICIAL_SITE = 'https://www.idarati.ma';

interface Topic {
  officialSite?: string;
  triggers: string[];
  /** Formulation trop large pour servir de nom a la demarche. */
  pattern?: RegExp;
  expansions: string[];
}

const DOMAIN_EXPANSION_DICT: Topic[] = [
  {
    triggers: [
      "\u0639\u0642\u062F \u0627\u0632\u062F\u064A\u0627\u062F",
      "\u0639\u0642\u062F \u0627\u0644\u0627\u0632\u062F\u064A\u0627\u062F",
      "\u0639\u0642\u062F \u0632\u062F\u064A\u0627\u062F",
      '3a9d zdiyad',
      '3a9d zyada',
      'izdiyad',
      'رسم الولادة',
      'عقد الولادة',
      'akd izdiyad',
      'acte de naissance',
      'acte naissance',
      'extrait de naissance',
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
      'soukna',
      'شهادة السكن',
      'certificat de residence',
      "certificat de r\u00E9sidence",
      'certificat residence',
      'attestation de résidence',
      'attestation de residence',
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
      'egaliz',
      'légalis',
      'نليغاليز',
      'نصحح الإمضاء',
      'المصادقة على التوقيع',
      'المصادقة على الإمضاء',
      'imda',
      'legalis',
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
    officialSite: 'https://www.cnie.ma',
    triggers: [
      "\u0627\u0644\u0628\u0637\u0627\u0642\u0629 \u0627\u0644\u0648\u0637\u0646\u064A\u0629",
      'bita9a wataniya',
      'carte nationale',
      "carte d'identité",
      'cnie',
    ],
    // « la carte » seule designe la carte nationale, pas « la carte grise ».
    pattern:
      /la carte(?!\s+(?:grise|bancaire|professionnelle|ramed|amo|de\s|d['’]\s?(?!identit)))|لاكارط(?!\s+(?:كريز|ديال))/,
    expansions: [
      "carte nationale identit\u00E9 \u00E9lectronique",
      'CNIE',
      "\u0627\u0644\u0628\u0637\u0627\u0642\u0629 \u0627\u0644\u0648\u0637\u0646\u064A\u0629 \u0644\u0644\u062A\u0639\u0631\u064A\u0641 \u0627\u0644\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A\u0629",
    ],
  },
  {
    officialSite: 'https://www.passeport.ma',
    triggers: ["\u0628\u0627\u0633\u0628\u0648\u0631", 'passeport', 'passport', 'pasport', 'الباسبور', "\u062C\u0648\u0627\u0632 \u0627\u0644\u0633\u0641\u0631", 'paspor'],
    expansions: [
      "passeport biom\u00E9trique",
      "\u062C\u0648\u0627\u0632 \u0627\u0644\u0633\u0641\u0631 \u0627\u0644\u0628\u064A\u0648\u0645\u062A\u0631\u064A",
    ],
  },
  {
    officialSite: 'https://www.chikaya.ma',
    triggers: ["\u0634\u0643\u0627\u064A\u0629", 'chikaya', "r\u00E9clamation", 'reclamation', "\u062A\u0638\u0644\u0645"],
    expansions: [
      "r\u00E9clamation administrative",
      "\u0634\u0643\u0627\u064A\u0629",
      "portail national des r\u00E9clamations",
      'chikaya',
    ],
  },
  {
    officialSite: 'https://www.narsa.ma',
    triggers: ['permis', 'البيرمي', 'رخصة السياقة'],
    expansions: ['permis de conduire', 'رخصة السياقة'],
  },
  {
    triggers: ['mariage', 'marier', 'tzewej', 'zwaj', 'الزواج', 'نتزوج'],
    expansions: ['mariage', 'الزواج'],
  },
  {
    officialSite: 'https://casierjudiciaire.justice.gov.ma',
    triggers: ['casier judiciaire', 'anthropométrique', 'anthropometrique', 'السجل العدلي'],
    expansions: ['casier judiciaire', 'fiche anthropométrique', 'السجل العدلي'],
  },
  {
    officialSite: 'https://www.narsa.ma',
    triggers: ['carte grise', 'البطاقة الرمادية', 'لاكارط كريز'],
    expansions: ['carte grise', 'البطاقة الرمادية'],
  },
  {
    triggers: ['cnss', 'الضمان الاجتماعي'],
    expansions: ['CNSS', 'sécurité sociale', 'الضمان الاجتماعي'],
  },
  {
    triggers: ['auto-entrepr', 'auto entrepr', 'المقاول الذاتي'],
    expansions: ['auto-entrepreneur', 'المقاول الذاتي'],
  },
];

const OUT_OF_SCOPE_LATIN_REGEX =
  /\b(météo|meteo|recettes?\s+(?:de\s+cuisine|du|des)|couscous|tajine|football|match|barca|raja|wydad|crypto|bitcoin|devoirs?\s+(?:de|d['’])|python|java\s+code|horoscope)\b/i;

/** « autorisation pour un match » reste une demarche. */
const ADMINISTRATIVE_REGEX =
  /autorisation|association|d[ée]clar|licence|permis|demande|inscription|attestation|certificat|administration|commune|taxe|imp[ôo]t|wra9|wraq|الوراق|وثائق|رخصة|شهادة|جمعية/i;

const OUT_OF_SCOPE_AR_REGEX =
  /(?:^|[\s.,!?\u061F])(\u0637\u0642\u0633|\u0648\u0635\u0641\u0629|\u0645\u0628\u0627\u0631\u0627\u0629|\u0627\u0644\u0637\u0642\u0633)(?=$|[\s.,!?\u061F])/;

const FOLLOW_UP_MAX_WORDS = 8;

@Injectable()
export class DarijaProcessorService {
  analyze(rawInput: string): LanguageAnalysis {
    const originalQuery = rawInput.trim().replace(/[\u200B-\u200D\uFEFF]/g, '');
    const lower = originalQuery.toLowerCase();

    const smallTalk = detectSmallTalk(originalQuery);
    const detectedLang = smallTalk?.lang ?? detectLanguage(originalQuery);

    const normalizedArabic = this.normalizeArabic(originalQuery);
    const transliterated =
      detectedLang === 'darija_arabizi' || detectedLang === 'mixed'
        ? this.transliterateArabiziTokens(normalizedArabic)
        : normalizedArabic;

    const topics = this.findTopics(lower, normalizedArabic);
    const expandedTerms = [...new Set(topics.flatMap((t) => t.expansions))];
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
      !ADMINISTRATIVE_REGEX.test(originalQuery) &&
      expandedTerms.length === 0;

    return {
      originalQuery,
      detectedLang,
      direction:
        detectedLang === 'ar' || detectedLang === 'darija_ar' ? 'rtl' : 'ltr',
      normalizedQuery: normalizedArabic,
      searchQueries,
      expandedTerms,
      topicNames: topics.flatMap((t) => t.triggers),
      officialSite:
        topics.find((t) => t.officialSite)?.officialSite ??
        DEFAULT_OFFICIAL_SITE,
      isVagueRequest: topics.length === 0 && isVagueRequest(originalQuery),
      isOutOfScopeCandidate,
      smallTalk: smallTalk?.kind ?? null,
    };
  }

  /**
   * « Combien ça coûte ? » ne dit pas de quoi on parle : la recherche reprend
   * alors la derniere demarche nommee dans la discussion.
   */
  withContext(
    analysis: LanguageAnalysis,
    earlierQuestions: string[],
  ): LanguageAnalysis {
    const words = analysis.originalQuery.split(/\s+/).length;
    if (analysis.expandedTerms.length > 0 || words > FOLLOW_UP_MAX_WORDS) {
      return analysis;
    }
    const topic = earlierQuestions
      .map((question) => this.analyze(question))
      .findLast((earlier) => earlier.expandedTerms.length > 0);
    if (!topic) return analysis;

    return {
      ...analysis,
      expandedTerms: topic.expandedTerms,
      topicNames: topic.topicNames,
      officialSite: topic.officialSite,
      isVagueRequest: false,
      searchQueries: [
        ...new Set([...topic.searchQueries, ...analysis.searchQueries]),
      ],
    };
  }

  /** Vrai si le texte cite une des demarches, sans tenir compte des accents ni de la casse. */
  mentionsTopic(text: string, topicNames: string[]): boolean {
    const plain = this.plain(text);
    return topicNames.some((name) => plain.includes(this.plain(name)));
  }

  private plain(text: string): string {
    return this.normalizeArabic(
      text
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036F]/g, '')
        .normalize('NFC')
        .replace(/’/g, "'"),
    );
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

  private findTopics(lower: string, normalizedAr: string): Topic[] {
    const latin = lower.replace(/’/g, "'");
    return DOMAIN_EXPANSION_DICT.filter(
      ({ triggers, pattern }) =>
        pattern?.test(latin) ||
        triggers.some(
          (t) =>
            latin.includes(t.toLowerCase()) ||
            normalizedAr.includes(this.normalizeArabic(t)),
        ),
    );
  }
}
