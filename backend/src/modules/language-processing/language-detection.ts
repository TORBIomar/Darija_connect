import type { SupportedLanguage } from './darija-processor.service';

/** Mots darija entiers, trop courts pour accepter une suite : ليا mais pas اليابان. */
const DARIJA_AR_WORDS =
  'فين واش فاش باش شنو شكون منين ليا دابا علاش نتا نتي هاد هادشي راه كاين كاينة ماشي حيت شي';

/** Debuts de mots darija : ديال couvre ديالي, ديالك, ديالها. */
const DARIJA_AR_STEMS =
  'بغيت بغين كيفاش شحال خاصني خاصك خاصنا خاسني الوريقات الوراق وراقي ديال عافاك نخرج نصاوب ندير ناخد نمشي غادي بزاف خويا عاون كيسو كيدا نليغاليز البيرمي لاكارط باسبور الباسبور الماتش البارح ليغاليز ليكاليز نطيب نتزوج';

const ARABIZI_WORDS = new Set(
  (
    'bghit bghina bghiti kifach kifash kifch ch7al sh7al chhal wach wash khassni khasni khassna khassek khass ' +
    'lwra9 wra9 lwraq wraq lwrak dyal dyali dyalk dyalo dyalha dial diali dialk 3afak chnou chno achno chnahiya ' +
    'mnin nkhrj nkherrej nsawb nakhod nakhoud ndir ndiro njdd njib nmchi nemchi ghadi kayn kayna bzaf chkoun ' +
    'labas kidayr kidayra bslama hamdollah hamdoullah ykhalik salam slm chokran choukran wakha daba hna ' +
    'chahadat shahadat chahada 3a9d bita9a l7ala lmadaniya sokna soukna zdiyad izdiyad nlegalizi tashih imda ' +
    'nta nti ntaya ntiya ki dayr choukrane salamou thella ntzewej lpassport lpasport nsa ta3limat ' +
    'liya lia tlfat tlef tlfet tsalat tsala msalia salat ghir hadchi b7al mezyan safi fo9ach fou9ach imta kat ndiro'
  ).split(' '),
);

/** « fin » (ou) et « machi » existent aussi en francais ou dans des noms. */
const AMBIGUOUS_ARABIZI = new Set(['fin', 'machi', 'bach']);

const FRENCH_HINTS =
  /(?:^|[^\p{L}])(?:le|la|les|de|du|des|un|une|au|aux|en|est|quels?|quelles?|pour|avec)(?=$|[^\p{L}])/iu;

/** 17h30, 7e, 2eme, 5ans, 20dh, A5, T2 : des chiffres colles a du francais. */
const FRENCH_NUMBER =
  /^(?:\d+h\d*|\d+(?:e|er|re|eme|nd|nde|ans?|mois|jours?|fois|pages?|bis|ter|dhs?|mad|km|cm|mm|m2|kg|go|mo|x)|[a-z]\d+|\d+[a-z]|co2|mp[34])$/;

/** Negation darija : ما قبلوش, ما كاينش. */
const DARIJA_NEGATION = /(?:^|[^\p{L}])و?ما\s?\p{L}{2,}ش(?=$|[^\p{L}])/u;

const LETTERS = '\\p{L}';
const start = `(?:^|[^${LETTERS}])[وف]?`;
const DARIJA_AR = new RegExp(
  `${start}(?:(?:${DARIJA_AR_WORDS.replace(/ /g, '|')})(?=$|[^${LETTERS}])|(?:${DARIJA_AR_STEMS.replace(/ /g, '|')}))`,
  'u',
);

function isArabizi(text: string): boolean {
  const plain = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036F]/g, '');
  const tokens = plain.match(/[a-z0-9]+/g) ?? [];
  if (tokens.some((t) => ARABIZI_WORDS.has(t))) return true;
  // Article ou verbe colle : lcarte, lwalidin, nbedel. Le francais ne commence
  // aucun mot courant ainsi.
  if (
    tokens.some(
      (t) =>
        /^(?:l[bcdfghjkmpqrstvwxz]|n[bcdfghjkmpqrstvwxz])[a-z]*[aeiou][a-z]*$/.test(
          t,
        ) && t.length >= 4,
    )
  ) {
    return true;
  }
  // 3, 7 et 9 notent des lettres arabes : 3la, b7al, wra9.
  if (
    tokens.some(
      (t) => /[a-z][235789]|[235789][a-z]/.test(t) && !FRENCH_NUMBER.test(t),
    )
  ) {
    return true;
  }
  return (
    tokens.some((t) => AMBIGUOUS_ARABIZI.has(t)) && !FRENCH_HINTS.test(plain)
  );
}

export function detectLanguage(text: string): SupportedLanguage {
  const hasArabic = /[\u0600-\u06FF]/.test(text);
  if (!hasArabic) return isArabizi(text) ? 'darija_arabizi' : 'fr';

  const latinWords = text.match(/[a-z]+/gi) ?? [];
  if (latinWords.length >= 2) return 'mixed';
  const plain = text.replace(/[\u064B-\u065F\u0670\u0640]/g, '');
  return DARIJA_AR.test(plain) || DARIJA_NEGATION.test(plain)
    ? 'darija_ar'
    : 'ar';
}
