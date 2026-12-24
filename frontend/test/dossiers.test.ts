import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  addDossier,
  openDossier,
  progressLabel,
  readShelf,
  removeDossier,
  togglePiece,
  type Journey,
  type Shelf,
} from "../lib/dossiers";
import { updateStored } from "../lib/useStored";

function journey(title: string, pieces = ["CNIE", "Formulaire"]): Journey {
  return {
    title,
    organization: "Commune",
    summary: "",
    conditions: [],
    requiredDocuments: pieces,
    steps: [],
    officialLinks: [],
  };
}
const EMPTY: Shelf = { items: [], openId: null };
const add = (shelf: Shelf, title: string, query = title, pieces?: string[], language = "fr") =>
  addDossier(shelf, { journey: journey(title, pieces), query, language });
const titles = (shelf: Shelf) => shelf.items.map((d) => d.journey.title);

describe("plusieurs dossiers", () => {
  it("garde les dossiers précédents et leurs pièces cochées", () => {
    let shelf = add(EMPTY, "Résidence");
    const first = shelf.openId!;
    shelf = togglePiece(shelf, first, "CNIE");
    shelf = add(shelf, "Naissance");
    expect(titles(shelf)).toEqual(["Naissance", "Résidence"]);
    expect(shelf.openId).not.toBe(first);
    expect(shelf.items.find((d) => d.id === first)?.gathered).toEqual(["CNIE"]);
  });

  it("coche et décoche dans le bon dossier seulement", () => {
    let shelf = add(add(EMPTY, "Résidence"), "Naissance");
    const [naissance, residence] = shelf.items;
    shelf = togglePiece(shelf, residence.id, "CNIE");
    expect(shelf.items.map((d) => d.gathered)).toEqual([[], ["CNIE"]]);
    shelf = togglePiece(shelf, residence.id, "CNIE");
    expect(shelf.items.map((d) => d.gathered)).toEqual([[], []]);
    expect(shelf.items[0].id).toBe(naissance.id);
  });

  it("met à jour la même démarche sans doublon, en gardant les pièces encore demandées", () => {
    let shelf = add(EMPTY, "Résidence", "Certificat de résidence", ["CNIE", "Formulaire"]);
    const id = shelf.openId!;
    shelf = togglePiece(togglePiece(shelf, id, "CNIE"), id, "Formulaire");
    shelf = add(shelf, "Certificat", "  certificat de  RÉSIDENCE ", ["CNIE", "Photo"]);
    expect(shelf.items).toHaveLength(1);
    expect(shelf.items[0]).toMatchObject({ id, gathered: ["CNIE"], journey: { title: "Certificat" } });
  });

  it("garde à part la même démarche dans une autre langue", () => {
    const shelf = add(add(EMPTY, "Résidence", "residence"), "شهادة السكنى", "residence", undefined, "ar");
    expect(shelf.items).toHaveLength(2);
  });

  it("ouvre un voisin quand on supprime le dossier ouvert", () => {
    const full = add(add(add(EMPTY, "A"), "B"), "C");
    const [c, b, a] = full.items;
    expect(removeDossier(openDossier(full, b.id), b.id).openId).toBe(a.id);
    expect(removeDossier(openDossier(full, a.id), a.id).openId).toBe(b.id);
    expect(removeDossier(openDossier(full, c.id), a.id).openId).toBe(c.id);
    expect(removeDossier(add(EMPTY, "A"), add(EMPTY, "A").openId!)).toEqual(EMPTY);
  });

  it("reprend le dossier unique de l'ancienne version, sans le ranimer une fois supprimé", () => {
    const old = { journey: journey("Ancien"), gathered: ["CNIE"] };
    const shelf = readShelf(null, old);
    expect(shelf.items[0]).toMatchObject(old);
    expect(shelf.openId).toBe(shelf.items[0].id);
    expect(readShelf(EMPTY, old)).toEqual(EMPTY);
    expect(readShelf(null, null)).toEqual(EMPTY);
  });

  it("résume l'avancement d'un dossier", () => {
    let shelf = add(EMPTY, "A");
    expect(progressLabel(shelf.items[0])).toBe("0 pièce réunie sur 2");
    shelf = togglePiece(togglePiece(shelf, shelf.openId!, "CNIE"), shelf.openId!, "Formulaire");
    expect(progressLabel(shelf.items[0])).toBe("Toutes les pièces sont réunies.");
    expect(progressLabel(add(EMPTY, "B", "B", []).items[0])).toBe("Aucune pièce demandée");
  });
});

describe("valeurs gardées dans le navigateur", () => {
  let data: Map<string, string>;
  beforeEach(() => {
    data = new Map();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
      removeItem: (key: string) => void data.delete(key),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("part de la valeur enregistrée, même modifiée par un autre onglet", () => {
    updateStored<string[]>("local", "t1", [], (list) => [...list, "ici"]);
    data.set("t1", JSON.stringify(["ici", "autre onglet"]));
    updateStored<string[]>("local", "t1", [], (list) => [...list, "encore"]);
    expect(JSON.parse(data.get("t1")!)).toEqual(["ici", "autre onglet", "encore"]);
  });

  it("garde la valeur en mémoire quand le navigateur bloque le stockage", () => {
    const blocked = () => {
      throw new Error("bloqué");
    };
    vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked, removeItem: blocked });
    updateStored<string[]>("local", "t2", [], (list) => [...list, "a"]);
    const seen: string[][] = [];
    updateStored<string[]>("local", "t2", [], (list) => (seen.push(list), list));
    expect(seen).toEqual([["a"]]);
  });
});
