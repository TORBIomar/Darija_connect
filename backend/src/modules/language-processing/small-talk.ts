import type { SupportedLanguage } from './darija-processor.service';
import {
  replyLanguage,
  SYSTEM_MESSAGES,
  type ReplyLanguage,
} from './system-messages';

export type SmallTalk = 'greeting' | 'thanks' | 'goodbye' | 'help';

type Words = Partial<Record<ReplyLanguage, string>>;

const GREETINGS: Words = {
  fr: 'bonjour bjr bonsoir salut coucou hello hi hey',
  darija_arabizi:
    'salam salamo salamou slm ssalam assalam ahlan marhaba labas sba7 msa kidayr kidayra hamdollah hamdoullah',
  darija_ar: 'سلام السلام مرحبا أهلا صباح مساء لاباس لباس كيداير كيدايرة',
  ar: 'حالك',
};

const THANKS: Words = {
  fr: 'merci thanks',
  darija_arabizi:
    'choukran choukrane chokran chukran shukran barakallah barakallahoufik ykhalik ykhellik yrhem yrham',
  darija_ar: 'شكرا مشكور بارك يخليك يرحم الوالدين',
};

const GOODBYES: Words = {
  fr: 'revoir bye ciao journée soirée bientôt',
  darija_arabizi: 'bslama beslama thella',
  darija_ar: 'بسلامة بالسلامة تهلا',
};

/** Mots qui accompagnent une politesse, sans rien demander par eux-memes. */
const FILLERS: Words = {
  fr: 'ca va cv bien vous tu et a au tous monsieur madame beaucoup infiniment bonne ok svp stp',
  darija_arabizi:
    '3alaykoum 3alaykom 3alikoum 3alikom 3likoum 3likom 3lik alaykoum alikoum aleykoum wa w o ou khouya khoya khti lkhir nour bikhir bzaf bzzaf lik likom allah lah oufik 3afak ki dayr dayra safi lwalidin lwalidine walidin mezyan mzyan',
  darija_ar:
    'عليكم وعليكم عليك ورحمة الله وبركاته الخير النور وسهلا بك بكم بيك خويا ختي بخير بزاف جزيلا لك ليك ليكم فيك مع السلامة كيف كي داير دايرة راسك فراسك عافاك',
};

/** Premieres questions sur l'assistant lui-meme, comparees sans la politesse. */
const HELP: Record<ReplyLanguage, string[]> = {
  fr: [
    'aide',
    'aide moi',
    'aidez moi',
    'help',
    'tu peux m aider',
    'peux tu m aider',
    'pouvez vous m aider',
    'qui es tu',
    'tu es qui',
    'qui êtes vous',
    'que peux tu faire',
    'que sais tu faire',
    'comment ça marche',
    'à quoi tu sers',
  ],
  darija_arabizi: [
    'chkoun nta',
    'chkoun nti',
    'chkoun ntaya',
    'chkoun ntouma',
    '3awni',
    'wach t9der t3awni',
    'chno katdir',
    'chnou katdir',
    'nta chkoun',
    'nti chkoun',
    'ach katdir',
    'ach kat dir',
    'ach kat3ref dir',
    'chno kat3ref dir',
    'chno t9der dir',
    'chno t9der dir liya',
    'kifach katkhdem',
    'kifach kat khdem',
  ],
  darija_ar: [
    'شكون نتا',
    'شكون نتي',
    'شكون انت',
    'عاوني',
    'واش تقدر تعاوني',
    'شنو كدير',
    'شنو كتعرف دير',
    'نتا شكون',
    'شنو تقدر دير',
    'شنو كتقدر دير',
    'اش كتعرف دير',
    'كيفاش كتخدم',
  ],
  ar: [
    'من أنت',
    'ساعدني',
    'هل يمكنك مساعدتي',
    'كيف يمكنك مساعدتي',
    'ماذا يمكنك أن تفعل',
  ],
};

/** « Salaaam », « السَّلام » et « سلام » doivent se reconnaitre malgre leur graphie. */
export function words(text: string): string[] {
  const plain = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036F\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/(.)\1+/gu, '$1');
  return plain.match(/[\p{L}\p{N}]+/gu) ?? [];
}

function index(...groups: Words[]): Map<string, ReplyLanguage> {
  const result = new Map<string, ReplyLanguage>();
  for (const group of groups) {
    for (const [lang, list] of Object.entries(group)) {
      for (const word of words(list)) result.set(word, lang as ReplyLanguage);
    }
  }
  return result;
}

const KINDS: Array<[SmallTalk, Map<string, ReplyLanguage>]> = [
  ['thanks', index(THANKS)],
  ['goodbye', index(GOODBYES)],
  ['greeting', index(GREETINGS)],
];
const ALL_WORDS = index(FILLERS, GREETINGS, GOODBYES, THANKS);

export function isCourtesyWord(word: string): boolean {
  return ALL_WORDS.has(word);
}

const HELP_PHRASES = new Map(
  Object.entries(HELP).flatMap(([lang, phrases]) =>
    phrases.map((phrase) => [words(phrase).join(' '), lang as ReplyLanguage]),
  ),
);
const COURTESY = new Set([
  ...index(GREETINGS).keys(),
  ...words('svp stp 3afak عافاك ok'),
]);

/**
 * Reconnait un message fait uniquement de politesses. Un seul autre mot suffit
 * pour que ce soit une question : « salam, bghit chahadat sokna ».
 */
export function detectSmallTalk(
  text: string,
): { kind: SmallTalk; lang: SupportedLanguage } | null {
  const found = words(text);
  const help = HELP_PHRASES.get(
    found.filter((w) => !COURTESY.has(w)).join(' '),
  );
  if (help) return { kind: 'help', lang: help };

  if (!found.every((w) => ALL_WORDS.has(w))) return null;
  const kind = KINDS.find(([, vocabulary]) =>
    found.some((w) => vocabulary.has(w)),
  )?.[0];
  if (!kind) return null;

  const langs = found.map((w) => ALL_WORDS.get(w));
  const lang =
    (['ar', 'darija_ar', 'darija_arabizi'] as const).find((l) =>
      langs.includes(l),
    ) ?? 'fr';
  return { kind, lang };
}

interface SmallTalkReply {
  answer: string;
  followUps: string[];
}

const REPLIES: Record<ReplyLanguage, Record<SmallTalk, SmallTalkReply>> = {
  fr: {
    greeting: {
      answer:
        'Bonjour ! Je vous aide à préparer vos démarches administratives au Maroc. Quelle démarche voulez-vous faire ?',
      followUps: SYSTEM_MESSAGES.fr.examples,
    },
    thanks: {
      answer: 'Avec plaisir. Avez-vous une autre démarche à préparer ?',
      followUps: [],
    },
    goodbye: {
      answer: 'Au revoir, et bon courage pour vos démarches.',
      followUps: [],
    },
    help: {
      answer:
        'Je suis DarijaConnect, un assistant d’information sur les démarches administratives marocaines. Je réponds à partir de documents officiels et je cite mes sources. Je ne représente aucune administration. Quelle démarche voulez-vous faire ?',
      followUps: SYSTEM_MESSAGES.fr.examples,
    },
  },
  ar: {
    greeting: {
      answer:
        'مرحبا! أساعدك على إعداد مساطرك الإدارية في المغرب. ما هي المسطرة التي تريد القيام بها؟',
      followUps: SYSTEM_MESSAGES.ar.examples,
    },
    thanks: {
      answer: 'على الرحب والسعة. هل لديك مسطرة أخرى؟',
      followUps: [],
    },
    goodbye: {
      answer: 'مع السلامة، وبالتوفيق في مساطرك الإدارية.',
      followUps: [],
    },
    help: {
      answer:
        'أنا DarijaConnect، مساعد للمعلومات حول المساطر الإدارية المغربية. أجيب انطلاقا من وثائق رسمية وأذكر مصادري، ولا أمثل أي إدارة. ما هي المسطرة التي تريد القيام بها؟',
      followUps: SYSTEM_MESSAGES.ar.examples,
    },
  },
  darija_ar: {
    greeting: {
      answer:
        'السلام! كنعاونك توجد الوراق ديالك للإدارة فالمغرب. شنو بغيتي دير؟',
      followUps: SYSTEM_MESSAGES.darija_ar.examples,
    },
    thanks: {
      answer: 'بلا جميل! واش كاين شي حاجة أخرى بغيتي توجدها؟',
      followUps: [],
    },
    goodbye: { answer: 'بسلامة! الله يسهل عليك.', followUps: [] },
    help: {
      answer:
        'أنا DarijaConnect، كنعاونك تفهم المساطر الإدارية فالمغرب. كنجاوب من وثائق رسمية وكنعطيك المصدر، وما كنمثل حتى إدارة. شنو بغيتي دير؟',
      followUps: SYSTEM_MESSAGES.darija_ar.examples,
    },
  },
  darija_arabizi: {
    greeting: {
      answer:
        "Salam! Kan3awnek twejjed lwra9 dyalek l l'idara f lmaghrib. Chnou bghiti dir?",
      followUps: SYSTEM_MESSAGES.darija_arabizi.examples,
    },
    thanks: {
      answer: 'Bla jmil! Wach kayna chi 7aja khra bghiti twejjedha?',
      followUps: [],
    },
    goodbye: { answer: 'Bslama! Lah ysehel 3lik.', followUps: [] },
    help: {
      answer:
        'Ana DarijaConnect, kan3awnek tfhem les démarches administratives f lmaghrib. Kanjaweb mn wata2i9 rasmiya w kan3tik lmasdar, w ma kanmettel 7ta idara. Chnou bghiti dir?',
      followUps: SYSTEM_MESSAGES.darija_arabizi.examples,
    },
  },
};

export function smallTalkReply(
  kind: SmallTalk,
  lang: SupportedLanguage,
): SmallTalkReply {
  return REPLIES[replyLanguage(lang)][kind];
}
