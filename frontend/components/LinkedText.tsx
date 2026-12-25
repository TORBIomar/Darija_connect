import { splitLinks } from "../lib/links";

export function LinkedText({ text }: { text: string }) {
  return splitLinks(text).map((part, index) =>
    part.url ? (
      <a key={index} href={part.url} target="_blank" rel="noreferrer" dir="ltr" className="lien">
        {part.url.replace("https://", "")}
        <span className="sr-only"> (nouvel onglet)</span>
      </a>
    ) : (
      part.text
    ),
  );
}
