import { describe, expect, it } from "vitest";
import { domainLabel, isArabic, languageLabel, sourcesHeading } from "../lib/labels";

describe("libellés", () => {
  it("annonce les sources avec le bon pluriel", () => {
    expect(sourcesHeading("ANSWERED", 1)).toBe("Réponse appuyée sur 1 source officielle");
    expect(sourcesHeading("ANSWERED", 3)).toBe("Réponse appuyée sur 3 sources officielles");
  });

  it("n'annonce pas une réponse sourcée quand la question reste ouverte", () => {
    expect(sourcesHeading("CLARIFICATION", 2)).toBe("Documents consultés");
  });

  it("n'affiche jamais un code inconnu", () => {
    expect(languageLabel("unknown")).toBe("Autre");
    expect(domainLabel("new_domain")).toBe("Autre");
  });

  it("reconnaît un texte où l'arabe domine", () => {
    expect(isArabic("شهادة السكنى CNIE")).toBe(true);
    expect(isArabic("Certificat de résidence")).toBe(false);
    expect(isArabic("La شهادة de résidence se demande au guichet")).toBe(false);
  });
});
