import type { JourneyResponse } from "./api";
import { plural } from "./labels";

export type Journey = NonNullable<JourneyResponse["journey"]>;

export interface Dossier {
  id: string;
  /** Demande et langue d'origine : absentes des dossiers de l'ancienne version. */
  query?: string;
  language?: string;
  journey: Journey;
  gathered: string[];
}

/** Les dossiers gardés sur cet appareil, du plus récent au plus ancien. */
export interface Shelf {
  items: Dossier[];
  openId: string | null;
}

/** Ancien format : un seul dossier, remplacé à chaque nouvelle préparation. */
export type LegacyDossier = Pick<Dossier, "journey" | "gathered">;

export function readShelf(stored: Shelf | null, legacy: LegacyDossier | null): Shelf {
  if (stored) return stored;
  return legacy
    ? { items: [{ id: "1", ...legacy }], openId: "1" }
    : { items: [], openId: null };
}

const normalize = (text: string) => text.trim().replace(/\s+/g, " ").toLowerCase();

function sameProcedure(saved: Dossier, prepared: Omit<Dossier, "id" | "gathered">): boolean {
  if (
    saved.query !== undefined &&
    prepared.query !== undefined &&
    saved.language === prepared.language &&
    normalize(saved.query) === normalize(prepared.query)
  ) {
    return true;
  }
  return (
    saved.journey.title === prepared.journey.title &&
    saved.journey.organization === prepared.journey.organization
  );
}

/** Ajoute un dossier et l'ouvre. La même démarche est mise à jour, sans perdre ses coches. */
export function addDossier(
  shelf: Shelf,
  prepared: { journey: Journey; query: string; language: string },
): Shelf {
  const existing = shelf.items.find((d) => sameProcedure(d, prepared));
  if (existing) {
    const updated: Dossier = {
      ...prepared,
      id: existing.id,
      gathered: existing.gathered.filter((p) => prepared.journey.requiredDocuments.includes(p)),
    };
    return {
      items: shelf.items.map((d) => (d === existing ? updated : d)),
      openId: existing.id,
    };
  }
  const id = String(Math.max(0, ...shelf.items.map((d) => Number(d.id))) + 1);
  return { items: [{ ...prepared, id, gathered: [] }, ...shelf.items], openId: id };
}

export function openDossier(shelf: Shelf, id: string): Shelf {
  return { ...shelf, openId: id };
}

export function togglePiece(shelf: Shelf, id: string, piece: string): Shelf {
  return {
    ...shelf,
    items: shelf.items.map((d) =>
      d.id !== id
        ? d
        : {
            ...d,
            gathered: d.gathered.includes(piece)
              ? d.gathered.filter((p) => p !== piece)
              : [...d.gathered, piece],
          },
    ),
  };
}

/** Supprime un dossier. S'il était ouvert, son voisin prend sa place. */
export function removeDossier(shelf: Shelf, id: string): Shelf {
  const index = shelf.items.findIndex((d) => d.id === id);
  const items = shelf.items.filter((d) => d.id !== id);
  if (shelf.openId !== id) return { ...shelf, items };
  return { items, openId: (items[index] ?? items.at(-1))?.id ?? null };
}

export function progressLabel({ journey, gathered }: Dossier): string {
  const total = journey.requiredDocuments.length;
  const done = journey.requiredDocuments.filter((p) => gathered.includes(p)).length;
  if (total === 0) return "Aucune pièce demandée";
  return done === total
    ? "Toutes les pièces sont réunies."
    : `${plural(done, "pièce réunie", "pièces réunies")} sur ${total}`;
}
