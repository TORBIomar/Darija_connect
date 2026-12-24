import type { SupportedLanguage } from './darija-processor.service';

export type SmallTalk = 'greeting' | 'thanks';

const GREETINGS = {
  fr: 'bonjour bjr bonsoir salut coucou hello hi hey',
  darija_arabizi: 'salam salamo slm ssalam assalam ahlan marhaba labas sba7 msa',
  darija_ar: 'سلام السلام مرحبا أهلا صباح مساء لاباس لباس',
};

const THANKS = {
  fr: 'merci thanks',
  darija_arabizi: 'choukran chokran chukran shukran barakallah barakallahoufik',
  darija_ar: 'شكرا مشكور بارك',
};

/** Mots qui accompagnent une politesse, sans rien demander par eux-memes. */
const FILLERS = {
  fr: 'ca va bien vous tu et a tous monsieur madame beaucoup infiniment',
  darija_arabizi:
    '3alaykoum 3alaykom 3alikoum 3alikom 3likoum 3likom alaykoum alikoum aleykoum wa w o ou khouya khoya khti lkhir nour bikhir bzaf bzzaf lik likom allah oufik',
  darija_ar:
    'عليكم وعليكم ورحمة الله وبركاته الخير النور وسهلا بك بكم بيك خويا ختي بخير بزاف جزيلا لك ليك ليكم فيك',
};

type Words = Record<keyof typeof GREETINGS, string>;

/** « Salaaam », « السَّلام » et « سلام » doivent se reconnaitre malgre leur graphie. */
function words(text: string): string[] {
  const plain = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036F\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/(.)\1+/gu, '$1');
  return plain.match(/[\p{L}\p{N}]+/gu) ?? [];
}

function index(...groups: Words[]): Map<string, SupportedLanguage> {
  const result = new Map<string, SupportedLanguage>();
  for (const group of groups) {
    for (const [lang, list] of Object.entries(group)) {
      for (const word of words(list)) {
        result.set(word, lang as SupportedLanguage);
      }
    }
  }
  return result;
}

const GREETING_WORDS = index(GREETINGS);
const THANKS_WORDS = index(THANKS);
const ALL_WORDS = index(FILLERS, GREETINGS, THANKS);

/**
 * Reconnait un message fait uniquement de politesses. Un seul autre mot suffit
 * pour que ce soit une question : « salam, bghit chahadat sokna ».
 */
export function detectSmallTalk(
  text: string,
): { kind: SmallTalk; lang: SupportedLanguage } | null {
  const found = words(text);
  if (found.length === 0 || !found.every((w) => ALL_WORDS.has(w))) return null;

  const thanks = found.some((w) => THANKS_WORDS.has(w));
  if (!thanks && !found.some((w) => GREETING_WORDS.has(w))) return null;

  const langs = found.map((w) => ALL_WORDS.get(w));
  const lang =
    (['darija_ar', 'darija_arabizi'] as const).find((l) => langs.includes(l)) ??
    'fr';
  return { kind: thanks ? 'thanks' : 'greeting', lang };
}

interface SmallTalkReply {
  answer: string;
  followUps: string[];
}

const REPLIES: Record<
  'fr' | 'ar' | 'darija_ar' | 'darija_arabizi',
  Record<SmallTalk, SmallTalkReply>
> = {
  fr: {
    greeting: {
      answer:
        'Bonjour ! Je vous aide à préparer vos démarches administratives au Maroc. Quelle démarche voulez-vous faire ?',
      followUps: [
        'Comment obtenir un acte de naissance ?',
        'Quels documents pour un certificat de résidence ?',
      ],
    },
    thanks: {
      answer: 'Avec plaisir. Avez-vous une autre démarche à préparer ?',
      followUps: [],
    },
  },
  ar: {
    greeting: {
      answer:
        'مرحبا! أساعدك على إعداد مساطرك الإدارية في المغرب. ما هي المسطرة التي تريد القيام بها؟',
      followUps: [
        'كيف أحصل على عقد الازدياد؟',
        'ما هي وثائق شهادة السكنى؟',
      ],
    },
    thanks: {
      answer: 'على الرحب والسعة. هل لديك مسطرة أخرى؟',
      followUps: [],
    },
  },
  darija_ar: {
    greeting: {
      answer:
        'السلام! كنعاونك توجد الوراق ديالك للإدارة فالمغرب. شنو بغيتي دير؟',
      followUps: ['كيفاش نخرج عقد الازدياد؟', 'شنو الوراق ديال شهادة السكنى؟'],
    },
    thanks: {
      answer: 'بلا جميل! واش كاين شي حاجة أخرى بغيتي توجدها؟',
      followUps: [],
    },
  },
  darija_arabizi: {
    greeting: {
      answer:
        "Salam! Kan3awnek twejjed lwra9 dyalek l l'idara f lmaghrib. Chnou bghiti dir?",
      followUps: [
        'Kifach nkhrj 3a9d zdiyad?',
        'Chnou lwra9 dyal chahadat sokna?',
      ],
    },
    thanks: {
      answer: 'Bla jmil! Wach kayna chi 7aja khra bghiti twejjedha?',
      followUps: [],
    },
  },
};

export function smallTalkReply(
  kind: SmallTalk,
  lang: SupportedLanguage,
): SmallTalkReply {
  return REPLIES[lang === 'mixed' ? 'darija_ar' : lang][kind];
}
