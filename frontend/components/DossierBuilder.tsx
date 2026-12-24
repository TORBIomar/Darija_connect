"use client";

import { useRef, useState } from "react";
import { api, errorMessage, type JourneyResponse } from "../lib/api";
import { isArabic, plural } from "../lib/labels";
import { useStored } from "../lib/useStored";
import { LanguageSelect } from "./LanguageSelect";
import { ErrorNote, FieldError } from "./Page";

type Journey = NonNullable<JourneyResponse["journey"]>;
interface SavedDossier {
  journey: Journey;
  gathered: string[];
}

export function DossierBuilder() {
  const [query, setQuery] = useState("");
  const [queryError, setQueryError] = useState<string | null>(null);
  const [language, setLanguage] = useStored("dc_dossier_language", "fr");
  const [saved, setSaved] = useStored<SavedDossier | null>("dc_dossier", null);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);

  async function prepare() {
    if (loading) return;
    const text = query.trim();
    if (text.length < 3) {
      setQueryError("Indiquez la démarche, par exemple « certificat de résidence ».");
      field.current?.focus();
      return;
    }
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await api.generateJourney(text, language);
      if (res.journey) setSaved({ journey: res.journey, gathered: [] });
      else setNotice(res.message ?? "Aucune source officielle ne décrit cette démarche.");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }

  function toggle(piece: string) {
    if (!saved) return;
    const gathered = saved.gathered.includes(piece)
      ? saved.gathered.filter((p) => p !== piece)
      : [...saved.gathered, piece];
    setSaved({ ...saved, gathered });
  }

  return (
    <>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void prepare();
        }}
        className="mt-6 grid gap-4 md:grid-cols-[minmax(0,1fr)_13rem_auto] md:items-start"
      >
        <div>
          <label htmlFor="demarche" className="mb-1 block font-medium">
            Quelle démarche ?
          </label>
          <input
            id="demarche"
            ref={field}
            value={query}
            dir="auto"
            maxLength={500}
            autoComplete="off"
            aria-invalid={queryError ? true : undefined}
            aria-describedby="demarche-erreur"
            onChange={(e) => {
              setQuery(e.target.value);
              setQueryError(null);
            }}
            className="champ"
          />
          <FieldError id="demarche-erreur">{queryError}</FieldError>
        </div>
        <div>
          <label htmlFor="langue-dossier" className="mb-1 block font-medium">
            Langue du dossier
          </label>
          <LanguageSelect id="langue-dossier" value={language} onChange={setLanguage} />
        </div>
        <button type="submit" className="bouton md:mt-[1.85rem]" aria-disabled={loading}>
          {loading ? "Préparation…" : "Préparer le dossier"}
        </button>
      </form>

      <div className="mt-6 empty:hidden" aria-live="polite">
        {error && <ErrorNote onRetry={() => void prepare()}>{error}</ErrorNote>}
        {notice && (
          <p className="max-w-[65ch] border-s-4 border-contour bg-feuille px-4 py-3">{notice}</p>
        )}
      </div>

      {saved ? (
        <Folder dossier={saved} onToggle={toggle} />
      ) : (
        <p className="mt-8 max-w-[60ch] text-gris">
          Vous obtiendrez la liste des pièces à réunir et les étapes à suivre, tirées des
          documents officiels. Cochez chaque pièce au fur et à mesure : la liste reste sur cet
          appareil.
        </p>
      )}
    </>
  );
}

function Folder({
  dossier: { journey, gathered },
  onToggle,
}: {
  dossier: SavedDossier;
  onToggle: (piece: string) => void;
}) {
  const total = journey.requiredDocuments.length;
  const done = journey.requiredDocuments.filter((p) => gathered.includes(p)).length;
  const dir = isArabic(journey.title) ? "rtl" : "ltr";

  return (
    <section aria-labelledby="dossier-titre" dir={dir} className="mt-10">
      <div className="w-fit max-w-[85%] rounded-t-lg bg-chemise px-5 pt-4 text-sur-chemise">
        <h2 id="dossier-titre" className="text-xl font-semibold leading-snug">
          {journey.title}
        </h2>
        <p className="text-sm">{journey.organization}</p>
      </div>
      <div className="rounded-b-lg rounded-se-lg border-b-4 border-chemise-pli bg-chemise p-3 md:p-5">
        <div className="grid bg-feuille md:grid-cols-2">
          <div className="p-5 md:p-7">
            <h3 className="text-lg font-semibold">Pièces à réunir</h3>
            {total > 0 ? (
              <>
                <p role="status" className="text-sm text-gris" dir="ltr">
                  {done === total
                    ? "Toutes les pièces sont réunies."
                    : `${plural(done, "pièce réunie", "pièces réunies")} sur ${total}`}
                </p>
                <ul className="mt-3 divide-y divide-trait border-y border-trait">
                  {journey.requiredDocuments.map((piece) => {
                    const checked = gathered.includes(piece);
                    return (
                      <li key={piece}>
                        <label className="flex min-h-12 items-start gap-3 py-3">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => onToggle(piece)}
                            className="mt-0.5 size-5 shrink-0 accent-cachet"
                          />
                          <span className={checked ? "text-gris line-through" : undefined}>
                            {piece}
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </>
            ) : (
              <p className="mt-2 text-gris">Les sources ne listent aucune pièce.</p>
            )}

            {journey.conditions.length > 0 && (
              <>
                <h3 className="mt-7 text-lg font-semibold">Conditions</h3>
                <ul className="mt-2 list-disc space-y-1 ps-5">
                  {journey.conditions.map((condition) => (
                    <li key={condition}>{condition}</li>
                  ))}
                </ul>
              </>
            )}
          </div>

          <div className="border-t border-trait p-5 md:border-s md:border-t-0 md:p-7">
            <h3 className="text-lg font-semibold">Étapes</h3>
            {journey.steps.length > 0 ? (
              <ol className="mt-2 list-decimal space-y-4 ps-5 marker:font-semibold marker:text-cachet">
                {journey.steps.map((step, index) => (
                  <li key={`${index}-${step.title}`} className="ps-1">
                    <span className="font-medium">{step.title}</span>
                    <p className="text-gris">{step.detail}</p>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-2 text-gris">Les sources ne décrivent aucune étape.</p>
            )}

            {journey.officialLinks.length > 0 && (
              <>
                <h3 className="mt-7 text-lg font-semibold">Vérifier avant de vous déplacer</h3>
                <ul>
                  {journey.officialLinks.map((link) => (
                    <li key={link.url}>
                      <a
                        href={link.url}
                        target="_blank"
                        rel="noreferrer"
                        className="lien inline-flex min-h-11 items-center"
                      >
                        {link.label}
                        <span className="sr-only"> (nouvel onglet)</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </div>
      </div>
      {journey.summary && <p className="mt-4 max-w-[65ch] text-gris">{journey.summary}</p>}
    </section>
  );
}
