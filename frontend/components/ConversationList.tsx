"use client";

import { useState } from "react";
import type { ConversationSummary } from "../lib/api";

const SEARCH_FROM = 6;

export function ConversationList({
  conversations,
  currentId,
  onOpen,
  onDelete,
  onNew,
}: {
  conversations: ConversationSummary[];
  currentId: string | null;
  onOpen: (conversation: ConversationSummary) => void;
  onDelete: (conversation: ConversationSummary) => void;
  onNew: () => void;
}) {
  const [search, setSearch] = useState("");
  const term = search.trim().toLowerCase();
  // Une discussion sans message n'a rien à relire.
  const started = conversations.filter((c) => c._count?.messages !== 0);
  const shown = started.filter((c) => (c.title ?? "").toLowerCase().includes(term));

  return (
    <div className="p-4">
      <button type="button" onClick={onNew} className="bouton-discret w-full">
        Nouvelle question
      </button>

      <h2 className="mt-6 px-2 font-semibold">Mes discussions</h2>
      {started.length >= SEARCH_FROM && (
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Rechercher dans mes discussions"
          placeholder="Rechercher"
          className="champ mt-2"
        />
      )}

      {shown.length === 0 ? (
        <p className="mt-2 px-2 text-sm text-gris">
          {term
            ? "Aucune discussion ne correspond à cette recherche."
            : "Vos questions apparaîtront ici, sur ce navigateur uniquement."}
        </p>
      ) : (
        <ul className="mt-2">
          {shown.map((c) => {
            const title = c.title ?? "Discussion sans titre";
            const active = c.id === currentId;
            return (
              <li
                key={c.id}
                className={`flex items-center rounded-sm ${active ? "bg-feuille" : "hover:bg-feuille"}`}
              >
                <button
                  type="button"
                  dir="auto"
                  onClick={() => onOpen(c)}
                  aria-current={active ? "true" : undefined}
                  title={title}
                  className={`min-h-11 min-w-0 flex-1 truncate px-2 text-start text-[0.9375rem] ${active ? "font-medium" : ""}`}
                >
                  {title}
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(c)}
                  aria-label={`Supprimer « ${title} »`}
                  title="Supprimer"
                  className="flex size-11 shrink-0 items-center justify-center text-gris hover:text-alerte"
                >
                  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                    <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.6" />
                  </svg>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
