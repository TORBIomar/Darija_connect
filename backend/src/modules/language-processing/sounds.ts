import { words } from './small-talk';

/**
 * La darija n'a pas d'orthographe fixe : « chahadat soukna », « chahadat sokna »
 * et « شهادة السكنى » disent la meme chose. Un mot est donc ramene a ses
 * consonnes, identiques en lettres arabes et latines.
 */
const ARABIC: Record<string, string> = Object.fromEntries(
  Object.entries({
    b: 'بپ',
    t: 'تثط',
    j: 'ج',
    7: 'ح',
    5: 'خ',
    d: 'دذضظ',
    r: 'ر',
    s: 'زسص',
    x: 'ش',
    3: 'ع',
    g: 'غگڭ',
    f: 'فڤ',
    9: 'ق',
    k: 'ك',
    l: 'ل',
    m: 'م',
    n: 'ن',
  }).flatMap(([sound, letters]) =>
    Array.from(letters, (letter) => [letter, sound]),
  ),
);

export function soundOf(word: string): string {
  return word
    .replace(/[\u0600-\u06FF]/g, (letter) => ARABIC[letter] ?? '')
    .replace(/ch|sh/g, 'x')
    .replace(/kh/g, '5')
    .replace(/gh/g, 'G')
    .replace(/ph/g, 'f')
    .replace(/c(?=[eiy])/g, 's')
    .replace(/g(?=[eiy])/g, 'j')
    .replace(/G/g, 'g')
    .replace(/c/g, 'k')
    .replace(/q/g, '9')
    .replace(/p/g, 'b')
    .replace(/v/g, 'f')
    .replace(/z/g, 's')
    .replace(/[aeiouywh]/g, '')
    .replace(/(.)\1+/g, '$1');
}

/** Articles et prepositions colles au mot : lpermis, lacarte, الباسبور, بالبطاقة. */
const PREFIX = /^(?:[وفبل]?ال|لل|لا|[وفبل]|la|[ldfb])(?=.{3})/;

export interface Token {
  word: string;
  /** Le mot, avec et sans ce qui est colle devant. */
  forms: string[];
  sounds: string[];
}

export function tokenize(text: string): Token[] {
  return words(text).map((word) => {
    const forms = [...new Set([word, word.replace(PREFIX, '')])];
    return { word, forms, sounds: forms.map(soundOf) };
  });
}

/** Petits mots permis entre deux mots d'une expression : « acte DE naissance ». */
const LINKS = new Set(
  words('d de du des la le l el n mn men dyal dial 3la ديال د من على'),
);

export interface Phrase {
  exact: boolean;
  parts: Token[];
}

/** « =cin » se compare lettre a lettre : trop court pour se fier au son. */
export function phrase(source: string): Phrase {
  const exact = source.startsWith('=');
  return {
    exact,
    parts: tokenize(source.replace(/^=/, '')).filter(
      ({ word }) => !LINKS.has(word),
    ),
  };
}

function same(token: Token, part: Token, exact: boolean): boolean {
  return exact
    ? token.forms.some((form) => part.forms.includes(form))
    : token.sounds.some((sound) => part.sounds.includes(sound));
}

export function containsPhrase(
  tokens: Token[],
  { exact, parts }: Phrase,
): boolean {
  return tokens.some((_, start) => {
    let at = start;
    return parts.every((part, i) => {
      while (i > 0 && at < tokens.length && LINKS.has(tokens[at].word)) at++;
      return at < tokens.length && same(tokens[at++], part, exact);
    });
  });
}

export function isLink(token: Token | undefined): boolean {
  return token !== undefined && LINKS.has(token.word);
}
