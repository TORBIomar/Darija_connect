"use client";

import { useState } from "react";
import { api, errorMessage, type Citation } from "../lib/api";
import { isArabic, sourcesHeading } from "../lib/labels";
import { LinkedText } from "./LinkedText";

export interface AnswerItem {
  id: string;
  messageId?: string;
  text: string;
  direction: "ltr" | "rtl";
  status?: string;
  citations: Citation[];
  followUps: string[];
  note?: string;
  helpful?: boolean;
}

export function Answer({ item, onAsk }: { item: AnswerItem; onAsk: (text: string) => void }) {
  const hasSources = item.citations.length > 0;

  return (
    <article
      className={hasSources ? "grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-10" : undefined}
    >
      <div className="min-w-0">
        <p
          dir={item.direction}
          className="max-w-[65ch] whitespace-pre-wrap text-[1.0625rem] leading-relaxed [overflow-wrap:anywhere] rtl:ml-auto"
        >
          <LinkedText text={item.text} />
        </p>
        {item.note && (
          <p dir="auto" className="mt-3 max-w-[65ch] text-gris">
            {item.note}
          </p>
        )}

        {item.followUps.length > 0 && (
          <ul dir={item.direction} className="mt-4 flex flex-col items-start">
            {item.followUps.map((question) => (
              <li key={question} className="max-w-full">
                <button
                  type="button"
                  dir={isArabic(question) ? "rtl" : "ltr"}
                  onClick={() => onAsk(question)}
                  className="lien min-h-11 text-start"
                >
                  {question}
                </button>
              </li>
            ))}
          </ul>
        )}

        {item.messageId && item.status === "ANSWERED" && (
          <Feedback messageId={item.messageId} initial={item.helpful} />
        )}
      </div>

      {hasSources && (
        <aside aria-label="Sources de la réponse" className="lg:border-s lg:border-trait lg:ps-6">
          <h3 className="text-sm font-semibold">
            {sourcesHeading(item.status, item.citations.length)}
          </h3>
          <ul className="mt-2 space-y-4">
            {item.citations.map((c) => (
              <li key={c.label} className="text-sm">
                <a
                  href={c.officialUrl}
                  target="_blank"
                  rel="noreferrer"
                  dir="auto"
                  className="lien font-medium"
                >
                  {c.documentTitle}
                  <span className="sr-only"> (nouvel onglet)</span>
                </a>
                <p className="text-gris" dir="auto">
                  {c.organization}
                </p>
                <details>
                  <summary className="py-3 text-gris">Lire le passage</summary>
                  <blockquote dir="auto" className="mt-1 border-s-2 border-trait ps-3">
                    {c.excerpt}
                  </blockquote>
                </details>
              </li>
            ))}
          </ul>
        </aside>
      )}
    </article>
  );
}

function Feedback({ messageId, initial }: { messageId: string; initial?: boolean }) {
  const [choice, setChoice] = useState<boolean | undefined>(initial);
  const [error, setError] = useState<string | null>(null);

  async function choose(helpful: boolean) {
    const previous = choice;
    setChoice(helpful);
    setError(null);
    try {
      await api.sendFeedback(messageId, helpful);
    } catch (e) {
      setChoice(previous);
      setError(errorMessage(e));
    }
  }

  return (
    <div className="mt-4 text-sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span id={`avis-${messageId}`} className="text-gris">
          Cette réponse vous a-t-elle aidé ?
        </span>
        <div role="group" aria-labelledby={`avis-${messageId}`} className="flex gap-2">
          {[
            { value: true, text: "Oui" },
            { value: false, text: "Non" },
          ].map(({ value, text }) => (
            <button
              key={text}
              type="button"
              aria-pressed={choice === value}
              onClick={() => void choose(value)}
              className={`bouton-discret px-4 ${choice === value ? "border-cachet bg-papier text-cachet" : ""}`}
            >
              {text}
            </button>
          ))}
        </div>
        <span role="status" className="text-gris">
          {choice !== undefined && !error ? "Avis enregistré." : ""}
        </span>
      </div>
      {error && (
        <p role="alert" className="mt-1 text-alerte">
          {error}
        </p>
      )}
    </div>
  );
}
