/** Seules adresses rendues cliquables : un modèle d'IA peut en inventer d'autres. */
const OFFICIAL_SITES = [
  "https://www.idarati.ma",
  "https://www.passeport.ma",
  "https://www.cnie.ma",
  "https://www.chikaya.ma",
  "https://www.narsa.ma",
  "https://casierjudiciaire.justice.gov.ma",
];

export interface TextPart {
  text: string;
  url?: string;
}

/** Découpe un texte en isolant les adresses officielles, reconnues mot entier. */
export function splitLinks(text: string): TextPart[] {
  return text
    .split(/(\s+)/)
    .reduce<TextPart[]>((parts, word) => {
      const last = parts.at(-1);
      if (OFFICIAL_SITES.includes(word)) parts.push({ text: word, url: word });
      else if (last && !last.url) last.text += word;
      else parts.push({ text: word });
      return parts;
    }, [])
    .filter((part) => part.text !== "");
}
