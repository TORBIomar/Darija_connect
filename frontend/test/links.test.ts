import { expect, it } from "vitest";
import { splitLinks } from "../lib/links";

it("isole l'adresse officielle", () => {
  expect(splitLinks("Voir le site :\nhttps://www.passeport.ma")).toEqual([
    { text: "Voir le site :\n" },
    { text: "https://www.passeport.ma", url: "https://www.passeport.ma" },
  ]);
});

it.each([
  "https://www.passeport.ma.exemple.com",
  "https://passeport-maroc.com",
  "javascript:alert(1)",
])("laisse %s en texte simple", (address) => {
  expect(splitLinks(`Voir ${address}`)).toEqual([{ text: `Voir ${address}` }]);
});

it("ne change pas un texte sans adresse", () => {
  expect(splitLinks("Une  réponse\nsur deux lignes.")).toEqual([
    { text: "Une  réponse\nsur deux lignes." },
  ]);
});
