"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  api,
  ApiError,
  errorMessage,
  type AdminDocumentItem,
  type AnalyticsOverview,
  type SourceItem,
} from "../lib/api";
import { formatDate, languageLabel, plural } from "../lib/labels";
import { useStored } from "../lib/useStored";
import { ConfirmDialog } from "./ConfirmDialog";
import { ErrorNote, FieldError } from "./Page";

export function AdminPanel() {
  const [adminKey, setAdminKey] = useStored<string | null>("dc_admin_key", null, "session");
  const [rejected, setRejected] = useState<string | null>(null);

  const reject = useCallback(
    (message: string) => {
      setRejected(message);
      setAdminKey(null);
    },
    [setAdminKey],
  );

  return adminKey ? (
    <Dashboard adminKey={adminKey} onRejected={reject} onLeave={() => setAdminKey(null)} />
  ) : (
    <KeyForm
      serverError={rejected}
      onSubmit={(key) => {
        setRejected(null);
        setAdminKey(key);
      }}
    />
  );
}

function KeyForm({
  serverError,
  onSubmit,
}: {
  serverError: string | null;
  onSubmit: (key: string) => void;
}) {
  const [key, setKey] = useState("");
  const [error, setError] = useState<string | null>(serverError);
  const field = useRef<HTMLInputElement>(null);

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (key.trim()) return onSubmit(key.trim());
        setError("Saisissez la clé administrateur.");
        field.current?.focus();
      }}
      className="mt-6 max-w-md"
    >
      <label htmlFor="cle-admin" className="mb-1 block font-medium">
        Clé administrateur
      </label>
      <input
        id="cle-admin"
        ref={field}
        type="password"
        autoComplete="off"
        value={key}
        aria-invalid={error ? true : undefined}
        aria-describedby="cle-aide cle-erreur"
        onChange={(e) => {
          setKey(e.target.value);
          setError(null);
        }}
        className="champ"
      />
      <FieldError id="cle-erreur">{error}</FieldError>
      <p id="cle-aide" className="mt-1.5 text-sm text-gris">
        C&apos;est la valeur de <code>ADMIN_API_KEY</code> dans <code>backend/.env</code>. Elle est
        oubliée à la fermeture de l&apos;onglet.
      </p>
      <button type="submit" className="bouton mt-4">
        Ouvrir l&apos;administration
      </button>
    </form>
  );
}

function Dashboard({
  adminKey,
  onRejected,
  onLeave,
}: {
  adminKey: string;
  onRejected: (message: string) => void;
  onLeave: () => void;
}) {
  const [data, setData] = useState<{
    analytics: AnalyticsOverview;
    sources: SourceItem[];
    documents: AdminDocumentItem[];
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<AdminDocumentItem | null>(null);

  const fail = useCallback(
    (e: unknown) => {
      if (e instanceof ApiError && e.status === 401) onRejected(e.message);
      else setError(errorMessage(e));
    },
    [onRejected],
  );

  const load = useCallback(
    () =>
      Promise.all([
        api.analyticsOverview(adminKey),
        api.adminSources(adminKey),
        api.adminDocuments(adminKey),
      ])
        .then(([analytics, sources, documents]) => {
          setData({ analytics, sources, documents });
          setError(null);
        })
        .catch(fail),
    [adminKey, fail],
  );
  useEffect(() => void load(), [load]);

  async function remove(id: string) {
    try {
      await api.deleteDocument(adminKey, id);
      await load();
    } catch (e) {
      fail(e);
    }
  }

  return (
    <>
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" onClick={() => void load()} className="bouton-discret">
          Actualiser
        </button>
        <button type="button" onClick={onLeave} className="bouton-discret">
          Oublier la clé
        </button>
      </div>
      {error && (
        <div className="mt-4">
          <ErrorNote onRetry={() => void load()}>{error}</ErrorNote>
        </div>
      )}
      {!data && !error && (
        <p role="status" className="mt-6 text-gris">
          Chargement…
        </p>
      )}
      {data && (
        <>
          <Usage analytics={data.analytics} />
          <ImportForm adminKey={adminKey} sources={data.sources} onDone={load} onError={fail} />
          <section className="mt-12">
            <h2 className="text-xl font-semibold">Documents importés</h2>
            {data.documents.length === 0 ? (
              <p className="mt-2 text-gris">
                Aucun document. Importez-en un pour que l&apos;assistant puisse répondre.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-trait border-y border-trait bg-feuille">
                {data.documents.map((d) => (
                  <li key={d.id} className="flex items-center justify-between gap-4 px-4 py-2">
                    <div className="min-w-0">
                      <p className="font-medium [overflow-wrap:anywhere]" dir="auto">
                        {d.title}
                      </p>
                      <p className="text-sm text-gris">
                        {d.source?.organization}, {plural(d._count?.chunks ?? 0, "passage", "passages")}
                        {d.collectedAt && `, importé le ${formatDate(d.collectedAt)}`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setToDelete(d)}
                      aria-label={`Supprimer « ${d.title} »`}
                      className="min-h-11 shrink-0 px-2 text-alerte underline underline-offset-4"
                    >
                      Supprimer
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
      {toDelete && (
        <ConfirmDialog
          title={`Supprimer « ${toDelete.title} » ?`}
          detail="L'assistant ne pourra plus s'appuyer sur ce document. Il faudra le réimporter pour l'utiliser à nouveau."
          confirmLabel="Supprimer le document"
          onConfirm={() => void remove(toDelete.id)}
          onClose={() => setToDelete(null)}
        />
      )}
    </>
  );
}

function Usage({ analytics: a }: { analytics: AnalyticsOverview }) {
  const percent = (value: number | null) => (value === null ? "Pas encore" : `${value} %`);
  const seconds = (ms: number | null) =>
    ms === null
      ? "Pas encore"
      : `${(ms / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} s`;
  const rows: Array<[string, string | number]> = [
    ["Discussions", a.totalConversations],
    ["Réponses données", a.totalResponses],
    ["Réponses avec source", percent(a.sourcedRatePercent)],
    ["Réponses jugées utiles", percent(a.helpfulRatePercent)],
    ["Sans source suffisante", a.insufficientCount],
    ["Hors du champ administratif", a.outOfScopeCount],
    ["Temps de réponse médian", seconds(a.medianLatencyMs)],
    ["Temps de réponse, 95 % des cas", seconds(a.p95LatencyMs)],
  ];
  const languages = Object.entries(a.languageBreakdown).sort((x, y) => y[1] - x[1]);

  return (
    <section className="mt-8">
      <h2 className="text-xl font-semibold">Utilisation</h2>
      <dl className="mt-3 grid gap-x-10 border-t border-trait md:grid-cols-2">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 border-b border-trait py-2.5">
            <dt className="text-gris">{label}</dt>
            <dd className="font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {languages.length > 0 && (
        <p className="mt-3 text-gris">
          Langues des réponses :{" "}
          {languages.map(([code, count]) => `${languageLabel(code)} (${count})`).join(", ")}.
        </p>
      )}
    </section>
  );
}

function ImportForm({
  adminKey,
  sources,
  onDone,
  onError,
}: {
  adminKey: string;
  sources: SourceItem[];
  onDone: () => Promise<void>;
  onError: (e: unknown) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [sourceId, setSourceId] = useState(sources[0]?.id ?? "");
  const [language, setLanguage] = useState("fr");
  const [errors, setErrors] = useState<{ file?: string; title?: string }>({});
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const fileField = useRef<HTMLInputElement>(null);
  const titleField = useRef<HTMLInputElement>(null);

  if (sources.length === 0) {
    return (
      <section className="mt-12">
        <h2 className="text-xl font-semibold">Importer un document</h2>
        <p className="mt-2 max-w-[60ch] text-gris">
          Un document se rattache à une source. Lancez <code>npm run seed</code> dans{" "}
          <code>backend/</code> pour ajouter les portails officiels.
        </p>
      </section>
    );
  }

  async function submit() {
    if (loading) return;
    const found = {
      file: file ? undefined : "Choisissez un fichier PDF, HTML ou TXT.",
      title: title.trim().length < 3 ? "Donnez un titre d'au moins 3 caractères." : undefined,
    };
    setErrors(found);
    if (found.file) return fileField.current?.focus();
    if (found.title || !file) return titleField.current?.focus();

    setLoading(true);
    setDone(null);
    try {
      await api.ingestPdf(adminKey, { file, sourceId, title: title.trim(), language });
      setDone(`« ${title.trim()} » est importé.`);
      setTitle("");
      setFile(null);
      if (fileField.current) fileField.current.value = "";
      await onDone();
    } catch (e) {
      onError(e);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="mt-12">
      <h2 className="text-xl font-semibold">Importer un document</h2>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        className="mt-3 grid gap-4 md:grid-cols-2"
      >
        <div>
          <label htmlFor="import-fichier" className="mb-1 block font-medium">
            Fichier officiel
          </label>
          <input
            id="import-fichier"
            ref={fileField}
            type="file"
            accept=".pdf,.html,.htm,.txt"
            aria-invalid={errors.file ? true : undefined}
            aria-describedby="import-fichier-erreur"
            onChange={(e) => {
              const chosen = e.target.files?.[0] ?? null;
              setFile(chosen);
              setErrors((x) => ({ ...x, file: undefined }));
              if (chosen && !title) {
                setTitle(chosen.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "));
              }
            }}
            className="champ file:me-3 file:border-0 file:bg-transparent file:font-medium file:text-cachet"
          />
          <FieldError id="import-fichier-erreur">{errors.file}</FieldError>
        </div>
        <div>
          <label htmlFor="import-titre" className="mb-1 block font-medium">
            Titre affiché aux usagers
          </label>
          <input
            id="import-titre"
            ref={titleField}
            value={title}
            dir="auto"
            maxLength={200}
            autoComplete="off"
            aria-invalid={errors.title ? true : undefined}
            aria-describedby="import-titre-erreur"
            onChange={(e) => {
              setTitle(e.target.value);
              setErrors((x) => ({ ...x, title: undefined }));
            }}
            className="champ"
          />
          <FieldError id="import-titre-erreur">{errors.title}</FieldError>
        </div>
        <div>
          <label htmlFor="import-source" className="mb-1 block font-medium">
            Source
          </label>
          <select
            id="import-source"
            value={sourceId}
            onChange={(e) => setSourceId(e.target.value)}
            className="champ"
          >
            {sources.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
                {s.verified ? "" : " (non vérifiée)"}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="import-langue" className="mb-1 block font-medium">
            Langue du document
          </label>
          <select
            id="import-langue"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="champ"
          >
            <option value="fr">Français</option>
            <option value="ar">Arabe</option>
            <option value="darija_ar">Darija</option>
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-4 md:col-span-2">
          <button type="submit" className="bouton" aria-disabled={loading}>
            {loading ? "Import en cours…" : "Importer le document"}
          </button>
          <p role="status" className="text-gris">
            {done}
          </p>
        </div>
      </form>
    </section>
  );
}
