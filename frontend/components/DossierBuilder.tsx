"use client";

import { useRef, useState } from "react";
import { api, errorMessage } from "../lib/api";
import {
  addDossier,
  openDossier,
  progressLabel,
  readShelf,
  removeDossier,
  togglePiece,
  type Dossier,
  type LegacyDossier,
  type Shelf,
} from "../lib/dossiers";
import { isArabic } from "../lib/labels";
import { updateStored, useStored } from "../lib/useStored";
import { ConfirmDialog } from "./ConfirmDialog";
import { LanguageSelect } from "./LanguageSelect";
import { LinkedText } from "./LinkedText";
import { ErrorNote, FieldError } from "./Page";

const SHELF_KEY = "dc_dossiers";
const LEGACY_KEY = "dc_dossier";
const TITLE_ID = "dossier-titre";

/** Attend l'affichage du dossier avant d'y amener l'usager. */
function showFolder(focus: boolean) {
  requestAnimationFrame(() => {
    const title = document.getElementById(TITLE_ID);
    if (focus) title?.focus({ preventScroll: true });
    title?.closest("section")?.scrollIntoView({ block: "start" });
  });
}

export function DossierBuilder() {
  const [query, setQuery] = useState("");
  const [queryError, setQueryError] = useState<string | null>(null);
  const [language, setLanguage] = useStored("dc_dossier_language", "auto");
  const [stored] = useStored<Shelf | null>(SHELF_KEY, null);
  const [legacy, clearLegacy] = useStored<LegacyDossier | null>(LEGACY_KEY, null);
  const [toDelete, setToDelete] = useState<Dossier | null>(null);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);

  const shelf = readShelf(stored, legacy);
  const open = shelf.items.find((d) => d.id === shelf.openId);

  function change(next: (shelf: Shelf) => Shelf) {
    updateStored<Shelf | null>("local", SHELF_KEY, null, (current) =>
      next(readShelf(current, legacy)),
    );
    // Repris dans la nouvelle liste : supprimer un dossier doit l'effacer partout.
    if (legacy) clearLegacy(null);
  }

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
      const { journey } = res;
      if (journey) {
        change((s) => addDossier(s, { journey, query: text, language }));
        showFolder(false);
      } else {
        setNotice(res.message ?? "Aucune source officielle ne décrit cette démarche.");
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }

  function remove(dossier: Dossier) {
    change((s) => removeDossier(s, dossier.id));
    if (shelf.items.length > 1) showFolder(true);
    else requestAnimationFrame(() => field.current?.focus());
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
          <LanguageSelect id="langue-dossier" allowAuto value={language} onChange={setLanguage} />
        </div>
        <button type="submit" className="bouton md:mt-[1.85rem]" aria-disabled={loading}>
          {loading ? "Préparation…" : "Préparer le dossier"}
        </button>
      </form>

      <div className="mt-6 empty:hidden" aria-live="polite">
        {error && <ErrorNote onRetry={() => void prepare()}>{error}</ErrorNote>}
        {notice && (
          <p
            dir="auto"
            className="max-w-[65ch] whitespace-pre-wrap border-s-4 border-contour bg-feuille px-4 py-3"
          >
            <LinkedText text={notice} />
          </p>
        )}
      </div>

      {shelf.items.length > 1 && (
        <DossierList
          dossiers={shelf.items}
          openId={shelf.openId}
          onOpen={(id) => {
            change((s) => openDossier(s, id));
            showFolder(true);
          }}
        />
      )}

      {open ? (
        <Folder
          dossier={open}
          onToggle={(piece) => change((s) => togglePiece(s, open.id, piece))}
          onDelete={() => setToDelete(open)}
        />
      ) : (
        <p className="mt-8 max-w-[60ch] text-gris">
          Vous obtiendrez la liste des pièces à réunir et les étapes à suivre, tirées des
          documents officiels. Cochez chaque pièce au fur et à mesure : la liste reste sur cet
          appareil.
        </p>
      )}

      {toDelete && (
        <ConfirmDialog
          title={`Supprimer « ${toDelete.journey.title} » ?`}
          detail="La liste des pièces et vos coches seront effacées de cet appareil."
          confirmLabel="Supprimer le dossier"
          onConfirm={() => remove(toDelete)}
          onClose={() => setToDelete(null)}
        />
      )}
    </>
  );
}

function DossierList({
  dossiers,
  openId,
  onOpen,
}: {
  dossiers: Dossier[];
  openId: string | null;
  onOpen: (id: string) => void;
}) {
  return (
    <nav aria-labelledby="mes-dossiers" className="mt-8">
      <h2 id="mes-dossiers" className="font-semibold">
        Mes dossiers
      </h2>
      <ul className="mt-2 divide-y divide-trait border-y border-trait">
        {dossiers.map((d) => {
          const active = d.id === openId;
          return (
            <li key={d.id}>
              <button
                type="button"
                aria-current={active ? "true" : undefined}
                onClick={() => onOpen(d.id)}
                className={`flex min-h-12 w-full flex-wrap items-baseline justify-between gap-x-6 border-s-4 px-3 py-2.5 text-start hover:bg-feuille ${
                  active ? "border-chemise-pli bg-feuille" : "border-transparent"
                }`}
              >
                <span
                  dir="auto"
                  className={`min-w-0 [overflow-wrap:anywhere] ${active ? "font-medium" : "text-cachet"}`}
                >
                  {d.journey.title}
                </span>
                <span className="text-sm text-gris">{progressLabel(d)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function Folder({
  dossier,
  onToggle,
  onDelete,
}: {
  dossier: Dossier;
  onToggle: (piece: string) => void;
  onDelete: () => void;
}) {
  const { journey, gathered } = dossier;
  const dir = isArabic(journey.title) ? "rtl" : "ltr";

  return (
    <section aria-labelledby={TITLE_ID} dir={dir} className="mt-8 scroll-mt-4">
      <div className="w-fit max-w-[85%] rounded-t-lg bg-chemise px-5 pt-4 text-sur-chemise">
        <h2 id={TITLE_ID} tabIndex={-1} className="text-xl font-semibold leading-snug">
          {journey.title}
        </h2>
        <p className="text-sm">{journey.organization}</p>
      </div>
      <div className="rounded-b-lg rounded-se-lg border-b-4 border-chemise-pli bg-chemise p-3 md:p-5">
        <div className="grid bg-feuille md:grid-cols-2">
          <div className="p-5 md:p-7">
            <h3 className="text-lg font-semibold">Pièces à réunir</h3>
            {journey.requiredDocuments.length > 0 ? (
              <>
                <p role="status" className="text-sm text-gris" dir="ltr">
                  {progressLabel(dossier)}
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
                    {step.detail && <p className="text-gris">{step.detail}</p>}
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
      <button
        type="button"
        onClick={onDelete}
        dir="ltr"
        className="mt-2 min-h-11 text-alerte underline underline-offset-4"
      >
        Supprimer ce dossier
      </button>
    </section>
  );
}
