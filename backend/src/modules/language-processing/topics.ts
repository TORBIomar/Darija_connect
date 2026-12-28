import {
  containsPhrase,
  isLink,
  phrase,
  tokenize,
  type Phrase,
  type Token,
} from './sounds';

/** Portail general, pour les demarches sans site dedie. */
export const DEFAULT_OFFICIAL_SITE = 'https://www.idarati.ma';

export interface Topic {
  id: string;
  officialSite?: string;
  /** Mots ajoutes a la recherche dans les documents. */
  expansions: string[];
  matches: (tokens: Token[]) => boolean;
}

interface TopicSource {
  id: string;
  officialSite?: string;
  /** Une seule orthographe suffit par prononciation ; « = » exige la lettre. */
  says: string[];
  /** Mots qui designent une autre demarche : « permis DE CONSTRUIRE ». */
  unless?: string[];
  also?: (tokens: Token[]) => boolean;
  expansions: string[];
}

const CARD = tokenize('carte')[0].sounds[0];
const OTHER_CARDS = phrases(
  'grise gris كريز bancaire guichet visa professionnelle ramed amo sejour etudiant verte sim',
);
const CARD_OWNERS = phrases(
  'identite nationale weldi wldi benti bnti mma bba khoya khti ولدي بنتي',
);

/** Mots trop courts pour se fier au son : « prime » se prononce comme « permis ». */
function exactly(list: string): string[] {
  return list.split(' ').map((word) => `=${word}`);
}

function phrases(list: string): Phrase[] {
  return list.split(' ').map(phrase);
}

function isOneOf(token: Token | undefined, list: Phrase[]): boolean {
  return token !== undefined && list.some((p) => containsPhrase([token], p));
}

/**
 * « la carte », « lcarte dyali » et « لاكارط » designent la carte nationale,
 * mais pas « la carte grise » ni « lcarte dyal lbanka ».
 */
function isBareCard(tokens: Token[]): boolean {
  return tokens.some((token, i) => {
    const glued = token.sounds.length > 1 && token.sounds[1] === CARD;
    const separate =
      token.sounds[0] === CARD &&
      ['la', 'ma', 'sa', 'ta'].includes(tokens[i - 1]?.word);
    if (!glued && !separate) return false;
    const next = tokens[i + 1];
    if (isLink(next)) return isOneOf(tokens[i + 2], CARD_OWNERS);
    return !isOneOf(next, OTHER_CARDS);
  });
}

const SOURCES: TopicSource[] = [
  {
    id: 'naissance',
    says: [
      'acte naissance',
      'dacte naissance',
      'extrait naissance',
      'copie intégrale',
      '3a9d zdiyad',
      'akd izdiyad',
      'رسم الولادة',
      'عقد الولادة',
      'نسخة كاملة',
      '=izdiyad',
      '=zdiyad',
      '=ازدياد',
    ],
    expansions: [
      'acte de naissance',
      'copie intégrale',
      'état civil',
      'عقد الازدياد',
      'الحالة المدنية',
      'watiqa',
    ],
  },
  {
    id: 'residence',
    says: [
      'certificat résidence',
      'certif résidence',
      'certifica résidence',
      'attestation résidence',
      'شهادة السكنى',
      'chahadat sokna',
      '=sokna',
      '=soukna',
      '=سكنى',
      '=سكنة',
    ],
    expansions: [
      'certificat de résidence',
      'شهادة السكنى',
      'autorité locale',
      'arrondissement',
      'السلطة المحلية',
    ],
  },
  {
    id: 'livret_famille',
    says: [
      'livret famille',
      'livré famille',
      'كناش الحالة',
      'konnach 7ala',
      'دفتر الحالة',
    ],
    expansions: [
      'état civil',
      'livret de famille',
      'الحالة المدنية',
      'commune',
    ],
  },
  {
    id: 'legalisation',
    says: [
      'المصادقة على التوقيع',
      '=imda',
      '=امضاء',
      '=امضا',
      '=signature',
      '=signatures',
    ],
    // legaliser, legalisation, nlegalizi, نليغاليز
    also: (tokens) =>
      tokens.some(
        (token) =>
          token.sounds.some((s) => /l[gj]ls/.test(s)) ||
          /ل[يى]?كا?ل[يى]?ز/.test(token.word),
      ),
    expansions: [
      'légalisation de signature',
      'تصحيح الإمضاء',
      'arrondissement',
    ],
  },
  {
    id: 'copie_conforme',
    says: ['copie conforme', 'certifiée conforme', 'نسخة مطابقة'],
    expansions: ['copie certifiée conforme à l’original', 'نسخة مطابقة للأصل'],
  },
  {
    id: 'carte_nationale',
    officialSite: 'https://www.cnie.ma',
    says: [
      'carte nationale',
      'carte identité',
      'carte didentite',
      'bita9a wataniya',
      'بطاقتي الوطنية',
      'karta wataniya',
      '=cin',
      '=cnie',
    ],
    also: isBareCard,
    expansions: [
      'carte nationale identité électronique',
      'CNIE',
      'البطاقة الوطنية للتعريف الإلكترونية',
    ],
  },
  {
    id: 'passeport',
    officialSite: 'https://www.passeport.ma',
    says: ['passeport', 'paspor', 'جواز السفر', '=jawaz', '=ljawaz', '=جواز'],
    expansions: ['passeport biométrique', 'جواز السفر البيومتري'],
  },
  {
    id: 'reclamation',
    officialSite: 'https://www.chikaya.ma',
    says: [
      'réclamation',
      'réclamations',
      'nchteki',
      '=nchki',
      '=nechki',
      '=chikaya',
      '=chikaia',
      '=chkaya',
      '=شكاية',
      '=شكايات',
      '=تظلم',
    ],
    expansions: [
      'réclamation administrative',
      'شكاية',
      'portail national des réclamations',
      'chikaya',
    ],
  },
  {
    id: 'permis',
    officialSite: 'https://www.narsa.ma',
    says: [
      'رخصة السياقة',
      ...exactly('permis permi parmis pirmi pirmis birmi بيرمي بيرميس برمي'),
    ],
    unless: ['construire', 'construction', 'habiter', 'lbni', 'البناء'],
    expansions: ['permis de conduire', 'رخصة السياقة'],
  },
  {
    id: 'mariage',
    says: [
      ...exactly(
        'mariage marier zwaj zawaj zewaj nzewej nzewj nzwej ntzewej ntzwej ntzewj tzewej tzwej زواج نتزوج نزوج تزوج',
      ),
    ],
    expansions: ['mariage', 'الزواج'],
  },
  {
    id: 'casier',
    officialSite: 'https://casierjudiciaire.justice.gov.ma',
    says: ['=casier', 'anthropométrique', 'السجل العدلي'],
    expansions: ['casier judiciaire', 'fiche anthropométrique', 'السجل العدلي'],
  },
  {
    id: 'carte_grise',
    officialSite: 'https://www.narsa.ma',
    says: ['carte grise', 'carte griz', 'لاكارط كريز', 'البطاقة الرمادية'],
    expansions: ['carte grise', 'البطاقة الرمادية'],
  },
  {
    id: 'cnss',
    says: ['=cnss', 'الضمان الاجتماعي'],
    expansions: ['CNSS', 'sécurité sociale', 'الضمان الاجتماعي'],
  },
  {
    id: 'auto_entrepreneur',
    says: ['auto entrepreneur', 'autoentrepreneur', 'المقاول الذاتي'],
    expansions: ['auto-entrepreneur', 'المقاول الذاتي'],
  },
];

export const TOPICS: Topic[] = SOURCES.map(
  ({ id, officialSite, says, unless = [], also, expansions }) => {
    const wanted = says.map(phrase);
    const excluded = unless.map((word) => phrase(`=${word}`));
    return {
      id,
      officialSite,
      expansions,
      matches: (tokens) =>
        !excluded.some((p) => containsPhrase(tokens, p)) &&
        (wanted.some((p) => containsPhrase(tokens, p)) ||
          (also?.(tokens) ?? false)),
    };
  },
);

export function findTopics(text: string): Topic[] {
  const tokens = tokenize(text);
  return TOPICS.filter((topic) => topic.matches(tokens));
}
