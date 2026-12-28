import { Injectable } from '@nestjs/common';
import { detectLanguage } from './language-detection';
import { detectSmallTalk, type SmallTalk } from './small-talk';
import { DEFAULT_OFFICIAL_SITE, findTopics } from './topics';
import { isVagueRequest } from './vague-request';

export type SupportedLanguage =
  'darija_ar' | 'darija_arabizi' | 'ar' | 'fr' | 'mixed';

export interface LanguageAnalysis {
  originalQuery: string;
  detectedLang: SupportedLanguage;
  direction: 'rtl' | 'ltr';
  normalizedQuery: string;
  searchQueries: string[];
  expandedTerms: string[];
  /** Demarches reconnues : une source doit en traiter une pour convenir. */
  topicIds: string[];
  /** Site ou trouver la demarche quand aucun document ne la couvre. */
  officialSite: string;
  /** Un papier est demande, sans dire lequel. */
  isVagueRequest: boolean;
  isOutOfScopeCandidate: boolean;
  /** Politesse ou demande d'aide seule : rien a chercher dans les sources. */
  smallTalk: SmallTalk | null;
}

const OUT_OF_SCOPE_LATIN_REGEX =
  /\b(météo|meteo|l?jaw|recettes?\s+(?:de\s+cuisine|du|des)|l?couscous|l?ksksou|l?tajine|n?tiyeb|ntayeb|ntyeb|football|l?match|l?koura|l?kora|barca|raja|wydad|crypto|bitcoin|devoirs?\s+(?:de|d['’])|python|java\s+code|horoscope|n[ou]kt?a)\b/i;

/** « autorisation pour un match » reste une demarche. */
const ADMINISTRATIVE_REGEX =
  /autorisation|association|d[ée]clar|licence|permis|demande|inscription|attestation|certificat|administration|commune|taxe|imp[ôo]t|wra9|wraq|الوراق|وثائق|رخصة|شهادة|جمعية/i;

const OUT_OF_SCOPE_AR_REGEX =
  /(?:^|[\s.,!?؟])(?:ال)?(?:طقس|وصفة|مباراة|ماتش|كورة|كسكسو|طاجين|نطيب|نكتة)(?=$|[\s.,!?؟])/;

const FOLLOW_UP_MAX_WORDS = 8;

const NEEDED_REGEX =
  /\b(?:khas\w*|daror\w*|darur\w*|lazem|faut|besoin|n[ée]cessaire|obligatoire)\b|خاص|خصني|ضرور|لازم|يلزم/i;
const WANTED_REGEX = /\b(?:bghi\w*|baghi\w*|veux|voudrais)\b|بغي|باغي|أريد/i;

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

    const topics = findTopics(originalQuery);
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
      topicIds: topics.map((t) => t.id),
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
    const ownTopic = analysis.topicIds.length > 0;
    // « wach darori la carte nationale ? » parle d'une piece, pas d'une autre demarche.
    const asksAboutPiece =
      NEEDED_REGEX.test(analysis.originalQuery) &&
      !WANTED_REGEX.test(analysis.originalQuery);
    if ((ownTopic && !asksAboutPiece) || words > FOLLOW_UP_MAX_WORDS) {
      return analysis;
    }
    const topic = earlierQuestions
      .map((question) => this.analyze(question))
      .findLast((earlier) => earlier.topicIds.length > 0);
    if (!topic) return analysis;

    return {
      ...analysis,
      expandedTerms: [
        ...new Set([...topic.expandedTerms, ...analysis.expandedTerms]),
      ],
      topicIds: [...new Set([...topic.topicIds, ...analysis.topicIds])],
      officialSite: topic.officialSite,
      isVagueRequest: false,
      searchQueries: [
        ...new Set([...topic.searchQueries, ...analysis.searchQueries]),
      ],
    };
  }

  /** Demarches dont parle un texte, quelle que soit la graphie. */
  topicIdsOf(text: string): string[] {
    return findTopics(text).map((topic) => topic.id);
  }

  normalizeArabic(text: string): string {
    return text
      .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
      .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')
      .replace(/\u0649/g, '\u064A')
      .replace(/[\u0763\u06AD\u06AF]/g, '\u0643')
      .replace(/\u06A4/g, '\u0641')
      .replace(/\u067E/g, '\u0628')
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
          .replace(/kh|5/g, '\u062E')
          .replace(/gh/g, '\u063A')
          .replace(/ch|sh/g, '\u0634')
          .replace(/3/g, '\u0639')
          .replace(/7/g, '\u062D')
          .replace(/9/g, '\u0642')
          .replace(/2/g, '\u0621');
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
      '\u0645\u0627',
      '\u0647\u064A',
      '\u0647\u0648',
      '\u0641\u064A',
      '\u0645\u0646',
      '\u0639\u0644\u0649',
      '\u0627\u0644\u0649',
      '\u062F\u064A\u0627\u0644',
    ]);
    const tokens = (
      text.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? []
    ).filter((t) => !stopwords.has(t));
    const unique = Array.from(new Set(tokens)).slice(0, 24);
    return unique.join(' | ');
  }
}
