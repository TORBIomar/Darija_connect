"use client";

import { useEffect, useState } from "react";
import {
  api,
  type AdminDocumentItem,
  type AnalyticsOverview,
  type SourceItem,
} from "../lib/api";

const STORAGE_KEY = "dc_admin_key";

export function AdminPanel({ onDataChange }: { onDataChange?: () => void }) {
  const [keyInput, setKeyInput] = useState("");
  const [adminKey, setAdminKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [analytics, setAnalytics] = useState<AnalyticsOverview | null>(null);
  const [sources, setSources] = useState<SourceItem[]>([]);
  const [documents, setDocuments] = useState<AdminDocumentItem[]>([]);

  // Upload PDF state
  const [sourceId, setSourceId] = useState("");
  const [docTitle, setDocTitle] = useState("");
  const [docLang, setDocLang] = useState("fr");
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);

  useEffect(() => {
    const saved = sessionStorage.getItem(STORAGE_KEY);
    if (saved) {
      setAdminKey(saved);
      void loadAll(saved);
    }
  }, []);

  async function loadAll(key: string) {
    setLoading(true);
    setError(null);
    try {
      const [stats, srcs, docs] = await Promise.all([
        api.analyticsOverview(key),
        api.adminSources(key),
        api.adminDocuments(key),
      ]);
      setAnalytics(stats);
      setSources(srcs);
      setDocuments(docs);
      if (srcs.length > 0) {
        setSourceId((prev) => prev || srcs[0].id);
      }
      setAdminKey(key);
      sessionStorage.setItem(STORAGE_KEY, key);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Cle invalide ou API inaccessible.";
      setError(msg);
      if (msg.includes("401")) {
        sessionStorage.removeItem(STORAGE_KEY);
        setAdminKey(null);
      }
    } finally {
      setLoading(false);
    }
  }

  function logout() {
    sessionStorage.removeItem(STORAGE_KEY);
    setAdminKey(null);
    setKeyInput("");
    setAnalytics(null);
    setDocuments([]);
    setUploadMsg(null);
    setError(null);
  }

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!adminKey || !pdfFile || !sourceId || !docTitle.trim()) return;
    setUploading(true);
    setUploadMsg(null);
    setError(null);
    try {
      const created = await api.ingestPdf(adminKey, {
        file: pdfFile,
        sourceId,
        title: docTitle.trim(),
        language: docLang,
      });
      setUploadMsg(
        `PDF indexe : "${created.title}" (${created._count?.chunks ?? "?"} chunk(s))`,
      );
      setDocTitle("");
      setPdfFile(null);
      await loadAll(adminKey);
      onDataChange?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Echec de l'import PDF.");
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(id: string, title: string) {
    if (!adminKey) return;
    if (!window.confirm(`Supprimer le document "${title}" et ses vecteurs ?`)) return;
    setError(null);
    try {
      await api.deleteDocument(adminKey, id);
      await loadAll(adminKey);
      onDataChange?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Echec de la suppression.");
    }
  }

  if (!adminKey) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Acces Admin / Analytics
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Saisissez la valeur de <code className="font-mono">ADMIN_API_KEY</code> (presente dans <code className="font-mono">backend\.env</code>). Elle reste stockee uniquement dans la session de cet onglet.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (keyInput.trim()) void loadAll(keyInput.trim());
          }}
          className="space-y-3"
        >
          <input
            type="password"
            value={keyInput}
            onChange={(e) => setKeyInput(e.target.value)}
            placeholder="x-admin-api-key"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-mono outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
          />
          {error && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={loading || !keyInput.trim()}
            className="w-full rounded-xl bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            {loading ? "Verification..." : "Se connecter"}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold text-slate-900">
          Tableau de bord Admin &amp; Corpus RAG
        </h2>
        <div className="flex gap-2">
          <button
            onClick={() => void loadAll(adminKey)}
            disabled={loading}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            {loading ? "Actualisation..." : "Actualiser"}
          </button>
          <button
            onClick={logout}
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
          >
            Deconnexion
          </button>
        </div>
      </div>

      {error && (
        <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
          {error}
        </p>
      )}
      {uploadMsg && (
        <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
          {uploadMsg}
        </p>
      )}

      {/* Analytics KPIs */}
      {analytics && (
        <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
          {[
            ["Conversations", analytics.totalConversations],
            ["Reponses", analytics.totalResponses],
            [
              "Taux source",
              analytics.sourcedRatePercent !== null
                ? `${analytics.sourcedRatePercent}%`
                : "-",
            ],
            ["Documents indexes", analytics.indexedDocumentsCount],
            [
              "Latence mediane",
              analytics.medianLatencyMs !== null
                ? `${analytics.medianLatencyMs} ms`
                : "-",
            ],
            [
              "Latence p95",
              analytics.p95LatencyMs !== null ? `${analytics.p95LatencyMs} ms` : "-",
            ],
            ["Sources verifiees", analytics.verifiedSourcesCount],
            ["Hors perimetre / Insuff.", `${analytics.outOfScopeCount} / ${analytics.insufficientCount}`],
          ].map(([label, val]) => (
            <div
              key={String(label)}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <p className="text-xs text-slate-500">{label}</p>
              <p className="mt-1 text-xl font-bold text-slate-900">{val}</p>
            </div>
          ))}
        </div>
      )}

      {/* Breakdowns */}
      {analytics && (
        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="text-xs font-semibold text-slate-700 mb-2">
              Repartition par langue
            </h3>
            <div className="flex flex-wrap gap-2">
              {Object.entries(analytics.languageBreakdown).map(([k, v]) => (
                <span
                  key={k}
                  className="rounded-full bg-slate-100 border border-slate-200 px-2.5 py-1 text-xs"
                >
                  <strong className="text-slate-800">{k}</strong> : {v}
                </span>
              ))}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="text-xs font-semibold text-slate-700 mb-2">
              Repartition par statut
            </h3>
            <div className="flex flex-wrap gap-2">
              {Object.entries(analytics.statusBreakdown).map(([k, v]) => (
                <span
                  key={k}
                  className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-xs text-emerald-800"
                >
                  <strong>{k}</strong> : {v}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Import PDF */}
      <form
        onSubmit={handleUpload}
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3"
      >
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            Importer une fiche officielle PDF (idarati.ma)
          </h3>
          <p className="text-xs text-slate-500">
            Envoie le fichier vers <code className="font-mono">POST /api/v1/admin/documents/ingest</code> (decoupage en chunks + vectorisation pgvector).
          </p>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <select
            value={sourceId}
            onChange={(e) => setSourceId(e.target.value)}
            required
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            {sources.map((s) => (
              <option key={s.id} value={s.id}>
                {s.organization} ({s.domain})
              </option>
            ))}
          </select>

          <input
            value={docTitle}
            onChange={(e) => setDocTitle(e.target.value)}
            placeholder="Titre de la fiche (ex: Passeport biometrique)"
            required
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
          />

          <select
            value={docLang}
            onChange={(e) => setDocLang(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="fr">Francais (fr)</option>
            <option value="ar">Arabe (ar)</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="file"
            accept=".pdf,application/pdf,.txt,.md,.html"
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              setPdfFile(f);
              if (f && !docTitle) {
                setDocTitle(f.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "));
              }
            }}
            className="text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-emerald-700 hover:file:bg-emerald-100"
          />
          <button
            type="submit"
            disabled={uploading || !pdfFile || !sourceId || !docTitle.trim()}
            className="ml-auto rounded-xl bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            {uploading ? "Indexation en cours..." : "Importer & Indexer"}
          </button>
        </div>
      </form>

      {/* Documents table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="text-sm font-bold text-slate-900 mb-3">
          Documents indexes ({documents.length})
        </h3>
        <div className="divide-y divide-slate-100">
          {documents.map((d) => (
            <div
              key={d.id}
              className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm"
            >
              <div className="min-w-0">
                <p className="font-medium text-slate-900 truncate">{d.title}</p>
                <p className="text-xs text-slate-500">
                  {d.source?.organization ?? "-"} &middot; {d.language} &middot;{" "}
                  {d._count?.chunks ?? 0} chunk(s)
                </p>
              </div>
              <button
                onClick={() => void handleDelete(d.id, d.title)}
                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs text-red-600 hover:bg-red-50"
              >
                Supprimer
              </button>
            </div>
          ))}
          {documents.length === 0 && (
            <p className="text-xs text-slate-500 py-2">
              Aucun document indexe pour le moment.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
