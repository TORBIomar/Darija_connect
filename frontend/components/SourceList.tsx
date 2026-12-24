"use client";

import { useCallback, useEffect, useState } from "react";
import { api, errorMessage, type SourceItem } from "../lib/api";
import { domainLabel, formatDate, plural } from "../lib/labels";
import { ErrorNote } from "./Page";

export function SourceList() {
  const [sources, setSources] = useState<SourceItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api
      .sources()
      .then((list) => {
        setSources(list);
        setError(null);
      })
      .catch((e: unknown) => setError(errorMessage(e)));
  }, []);
  useEffect(load, [load]);

  if (error) {
    return (
      <div className="mt-6">
        <ErrorNote onRetry={load}>{error}</ErrorNote>
      </div>
    );
  }
  if (!sources) {
    return (
      <p role="status" className="mt-6 text-gris">
        Chargement des sources…
      </p>
    );
  }
  if (sources.length === 0) {
    return (
      <p className="mt-6 max-w-[60ch]">
        Aucune source n&apos;est encore enregistrée. Tant que la liste est vide, l&apos;assistant ne
        peut répondre à aucune question.
      </p>
    );
  }

  return (
    <ul className="mt-6 divide-y divide-trait border-y border-trait bg-feuille">
      {sources.map((s) => (
        <li key={s.id} className="grid gap-x-8 gap-y-1 px-4 py-4 md:grid-cols-[minmax(0,1fr)_15rem] md:px-6">
          <div>
            <a href={s.officialUrl} target="_blank" rel="noreferrer" className="lien text-lg font-medium">
              {s.name}
              <span className="sr-only"> (nouvel onglet)</span>
            </a>
            <p className="text-gris">{s.organization}</p>
          </div>
          <div className="text-sm text-gris md:pt-1">
            <p>{domainLabel(s.domain)}</p>
            <p>
              {s.indexedDocumentCount
                ? plural(s.indexedDocumentCount, "document importé", "documents importés")
                : "Aucun document importé"}
            </p>
            {s.collectedAt && (
              <p className={s.isStale ? "text-alerte" : undefined}>
                {s.isStale ? "À revérifier, ajoutée" : "Ajoutée"} le {formatDate(s.collectedAt)}
              </p>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
