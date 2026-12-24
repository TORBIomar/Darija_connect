"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AdminPanel } from "../components/AdminPanel";
import {
  api,
  type Citation,
  type ConversationSummary,
  type ExplainResponse,
  type HealthResponse,
  type JourneyResponse,
  type SourceItem,
} from "../lib/api";

type Tab = "chat" | "journey" | "explain" | "sources" | "admin";

interface ChatItem {
  id: string;
  role: "user" | "assistant";
  text: string;
  direction: "ltr" | "rtl";
  status?: string;
  detectedLang?: string;
  latencyMs?: number;
  citations?: Citation[];
  followUps?: string[];
  uncertaintyNote?: string;
}

const SAMPLE_QUESTIONS = [
  "ch7al khass wra9 l 3a9d zdiyad?",
  "بغيت نخرج شهادة السكنى عافاك شنو الوراق؟",
  "Comment faire une légalisation de signature ?",
];

function hasArabic(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

function convLabel(c: ConversationSummary): string {
  if (c.title && c.title.trim()) return c.title.trim();
  if (c.createdAt) {
    return `Discussion ${new Date(c.createdAt).toLocaleDateString("fr-FR")}`;
  }
  return `Discussion ${c.id.slice(0, 6)}`;
}

export default function HomePage() {
  const [tab, setTab] = useState<Tab>("chat");
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [sources, setSources] = useState<SourceItem[]>([]);

  // Sidebar / Conversations state
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [search, setSearch] = useState("");
  const [convId, setConvId] = useState<string | null>(null);
  const [convTitle, setConvTitle] = useState("Nouvelle discussion");

  // Chat state
  const [messages, setMessages] = useState<ChatItem[]>([]);
  const [input, setInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Journey state
  const [journeyQuery, setJourneyQuery] = useState("certificat de residence");
  const [journeyLang, setJourneyLang] = useState("fr");
  const [journeyRes, setJourneyRes] = useState<JourneyResponse | null>(null);
  const [journeyLoading, setJourneyLoading] = useState(false);
  const [journeyError, setJourneyError] = useState<string | null>(null);
  const [checkedDocs, setCheckedDocs] = useState<Record<string, boolean>>({});

  // Explain state
  const [explainText, setExplainText] = useState("");
  const [explainLang, setExplainLang] = useState("fr");
  const [explainRes, setExplainRes] = useState<ExplainResponse | null>(null);
  const [explainLoading, setExplainLoading] = useState(false);
  const [explainError, setExplainError] = useState<string | null>(null);

  function refreshPublic() {
    api.health().then(setHealth).catch(() => setHealth(null));
    api.sources().then(setSources).catch(() => setSources([]));
  }

  function refreshConversations() {
    api
      .listConversations()
      .then((list) => setConversations(Array.isArray(list) ? list : []))
      .catch(() => {});
  }

  useEffect(() => {
    refreshPublic();
    refreshConversations();
  }, []);

  useEffect(() => {
    if (tab === "chat") {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, chatLoading, tab]);

  const filteredConversations = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => convLabel(c).toLowerCase().includes(q));
  }, [conversations, search]);

  function startNewChat() {
    setConvId(null);
    setConvTitle("Nouvelle discussion");
    setMessages([]);
    setChatError(null);
    setTab("chat");
    setTimeout(() => inputRef.current?.focus(), 0);
  }

  async function openConversation(c: ConversationSummary) {
    setTab("chat");
    setChatError(null);
    setConvId(c.id);
    setConvTitle(convLabel(c));
    try {
      const detail = await api.getConversation(c.id);
      const loaded: ChatItem[] = (detail.messages ?? []).map((m) => {
        const isUser = String(m.role).toLowerCase() === "user";
        return {
          id: m.id,
          role: isUser ? "user" : "assistant",
          text: m.content,
          direction: hasArabic(m.content) ? "rtl" : m.direction ?? "ltr",
          status: m.status,
          detectedLang: m.detectedLang,
          latencyMs: m.latencyMs,
          citations: m.citations,
          followUps: m.followUps,
          uncertaintyNote: m.uncertaintyNote,
        };
      });
      setMessages(loaded);
    } catch (e) {
      setChatError(e instanceof Error ? e.message : "Impossible de charger la discussion.");
    }
  }

  async function removeConversation(e: React.MouseEvent, id: string) {
    e.stopPropagation();
    try {
      await api.deleteConversation(id);
      if (convId === id) startNewChat();
      refreshConversations();
    } catch {}
  }

  async function sendChat(textToSend?: string) {
    const content = (textToSend ?? input).trim();
    if (!content || chatLoading) return;
    setTab("chat");
    setChatError(null);
    setInput("");
    if (!convId) {
      setConvTitle(content.length > 36 ? `${content.slice(0, 36)}…` : content);
    }
    setMessages((prev) => [
      ...prev,
      {
        id: `u-${Date.now()}`,
        role: "user",
        text: content,
        direction: hasArabic(content) ? "rtl" : "ltr",
      },
    ]);
    setChatLoading(true);
    try {
      let id = convId;
      if (!id) {
        const created = await api.createConversation();
        id = created.id;
        setConvId(id);
      }
      const res = await api.sendMessage(id, content);
      setMessages((prev) => [
        ...prev,
        {
          id: res.messageId,
          role: "assistant",
          text: res.answer,
          direction: hasArabic(res.answer) ? "rtl" : res.direction ?? "ltr",
          status: res.status,
          detectedLang: res.detectedLang,
          latencyMs: res.latencyMs,
          citations: res.citations,
          followUps: res.followUps,
          uncertaintyNote: res.uncertaintyNote,
        },
      ]);
      refreshConversations();
    } catch (e) {
      setChatError(e instanceof Error ? e.message : "Erreur de connexion API.");
    } finally {
      setChatLoading(false);
    }
  }

  async function runJourney() {
    if (!journeyQuery.trim() || journeyLoading) return;
    setJourneyError(null);
    setJourneyLoading(true);
    setCheckedDocs({});
    try {
      const res = await api.generateJourney(journeyQuery.trim(), journeyLang);
      setJourneyRes(res);
    } catch (e) {
      setJourneyError(e instanceof Error ? e.message : "Erreur API.");
    } finally {
      setJourneyLoading(false);
    }
  }

  async function runExplain() {
    if (!explainText.trim() || explainLoading) return;
    setExplainError(null);
    setExplainLoading(true);
    try {
      const res = await api.explainText(explainText.trim(), explainLang);
      setExplainRes(res);
    } catch (e) {
      setExplainError(e instanceof Error ? e.message : "Erreur API.");
    } finally {
      setExplainLoading(false);
    }
  }

  return (
    <div className="h-screen grid grid-cols-1 md:grid-cols-[280px_1fr] bg-[var(--fond)] text-[var(--encre)]">
      {/* Sidebar (template Atelier) */}
      <aside className="hidden md:flex flex-col gap-3 p-[20px_14px] border-r border-[var(--ligne)] overflow-y-auto">
        <div className="flex items-center justify-between px-1">
          <h1 className="text-[20px] font-bold tracking-tight">DarijaConnect</h1>
          <span
            title={
              health?.status === "ok"
                ? `API connectee (${health.aiConfigured.llmModel})`
                : "API hors ligne"
            }
            className={`h-2.5 w-2.5 rounded-full ${
              health?.status === "ok" ? "bg-emerald-500" : "bg-amber-500"
            }`}
          />
        </div>

        <button
          onClick={startNewChat}
          className="w-full rounded-[8px] bg-[var(--accent)] text-white font-medium py-2.5 px-3 text-[15px] hover:opacity-90 transition-opacity cursor-pointer"
        >
          Nouvelle discussion
        </button>

        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Rechercher"
          aria-label="Rechercher une discussion"
          className="w-full rounded-[8px] bg-[var(--panneau)] border border-[var(--ligne)] px-3 py-2.5 text-[14px] placeholder:text-[var(--gris)]"
        />

        <nav className="flex flex-col gap-1 mt-1" aria-label="Historique">
          {filteredConversations.map((c) => {
            const active = tab === "chat" && convId === c.id;
            return (
              <div
                key={c.id}
                onClick={() => void openConversation(c)}
                className={`group flex items-center justify-between gap-2 w-full text-left px-2.5 py-2 rounded-[8px] text-[14px] cursor-pointer transition-colors ${
                  active ? "bg-[var(--doux)] font-medium" : "hover:bg-[var(--doux)]"
                }`}
              >
                <span className="truncate">{convLabel(c)}</span>
                <button
                  onClick={(e) => void removeConversation(e, c.id)}
                  aria-label="Supprimer la discussion"
                  className="opacity-0 group-hover:opacity-100 text-xs text-[var(--gris)] hover:text-red-500 px-1 cursor-pointer"
                >
                  ×
                </button>
              </div>
            );
          })}
          {filteredConversations.length === 0 && (
            <p className="px-2.5 py-2 text-xs text-[var(--gris)]">
              Aucune discussion trouvée.
            </p>
          )}
        </nav>

        <div className="mt-auto pt-3 border-t border-[var(--ligne)] px-1 text-xs text-[var(--gris)] space-y-1">
          <p className="truncate">
            {health?.status === "ok"
              ? `API : ${health.aiConfigured.llmModel}`
              : "API hors ligne"}
          </p>
          <p>{sources.length} source(s) vérifiée(s)</p>
        </div>
      </aside>

      {/* Main panel (template Atelier) */}
      <main className="flex flex-col min-h-0 bg-[var(--panneau)]">
        <header className="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 border-b border-[var(--ligne)]">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-bold text-[15px] truncate">
              {tab === "chat"
                ? convTitle
                : tab === "journey"
                ? "Parcours administratif"
                : tab === "explain"
                ? "Expliquer un texte"
                : tab === "sources"
                ? `Sources vérifiées (${sources.length})`
                : "Admin & Analytics"}
            </span>
          </div>

          <div className="flex items-center gap-1 overflow-x-auto">
            {(
              [
                ["chat", "Assistant"],
                ["journey", "Parcours"],
                ["explain", "Expliquer"],
                ["sources", `Sources (${sources.length})`],
                ["admin", "Admin"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`px-3 py-1.5 rounded-[8px] text-[13px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                  tab === id
                    ? "bg-[var(--doux)] text-[var(--encre)]"
                    : "text-[var(--gris)] hover:bg-[var(--fond)]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </header>

        {/* CHAT VIEW */}
        {tab === "chat" && (
          <>
            <div
              id="fil"
              aria-live="polite"
              className="flex-1 overflow-y-auto p-6 flex flex-col gap-4"
            >
              {messages.length === 0 ? (
                <div className="m-auto max-w-lg text-center space-y-4">
                  <div>
                    <h2 className="text-lg font-bold">
                      Comment puis-je vous orienter ?
                    </h2>
                    <p className="mt-1 text-sm text-[var(--gris)]">
                      Posez votre question en Darija, Arabizi, Arabe ou Français. Les réponses s&apos;appuient sur les sources officielles indexées.
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-center gap-2">
                    {SAMPLE_QUESTIONS.map((q) => (
                      <button
                        key={q}
                        onClick={() => void sendChat(q)}
                        className="rounded-[8px] border border-[var(--ligne)] bg-[var(--fond)] px-3 py-2 text-xs hover:bg-[var(--doux)] transition-colors cursor-pointer"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-col gap-1.5 ${
                      m.role === "user" ? "items-end" : "items-start"
                    }`}
                  >
                    <div
                      dir={m.direction}
                      className={`max-w-[min(65ch,90%)] text-[15px] leading-[1.6] whitespace-pre-wrap ${
                        m.role === "user"
                          ? "bg-[var(--doux)] px-3.5 py-2.5 rounded-[14px_14px_2px_14px]"
                          : "py-1"
                      }`}
                    >
                      {m.role === "assistant" && m.status && (
                        <div
                          className="mb-1.5 flex flex-wrap items-center gap-2 text-[11px] font-medium text-[var(--gris)]"
                          dir="ltr"
                        >
                          <span className="rounded-full bg-[var(--doux)] text-[var(--encre)] px-2 py-0.5">
                            {m.status}
                          </span>
                          {m.detectedLang && <span>{m.detectedLang}</span>}
                          {m.latencyMs !== undefined && <span>{m.latencyMs} ms</span>}
                        </div>
                      )}
                      {m.text}
                    </div>

                    {m.uncertaintyNote && (
                      <p
                        dir={hasArabic(m.uncertaintyNote) ? "rtl" : "ltr"}
                        className="max-w-[min(65ch,90%)] rounded-[8px] border border-[var(--ligne)] bg-[var(--fond)] px-3 py-1.5 text-xs text-[var(--gris)]"
                      >
                        {m.uncertaintyNote}
                      </p>
                    )}

                    {m.citations && m.citations.length > 0 && (
                      <div className="flex flex-wrap gap-2 max-w-[min(65ch,90%)]">
                        {m.citations.map((c) => (
                          <a
                            key={c.chunkId}
                            href={c.officialUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--ligne)] bg-[var(--fond)] px-2.5 py-1 text-xs hover:bg-[var(--doux)] transition-colors"
                          >
                            <span className="font-bold text-[var(--accent)]">
                              [{c.label}]
                            </span>
                            <span>{c.documentTitle}</span>
                            <span className="text-[var(--gris)]">
                              ({Math.round(c.similarityScore * 100)}%)
                            </span>
                          </a>
                        ))}
                      </div>
                    )}

                    {m.followUps && m.followUps.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 max-w-[min(65ch,90%)] pt-0.5">
                        {m.followUps.map((f) => (
                          <button
                            key={f}
                            onClick={() => void sendChat(f)}
                            className="text-xs rounded-[8px] border border-[var(--ligne)] bg-[var(--fond)] hover:bg-[var(--doux)] px-2.5 py-1 text-[var(--gris)] cursor-pointer transition-colors"
                          >
                            {f}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}

              {chatLoading && (
                <p className="text-sm text-[var(--gris)] animate-pulse">
                  Recherche dans les sources et rédaction…
                </p>
              )}
              <div ref={chatEndRef} />
            </div>

            {chatError && (
              <p className="mx-6 mb-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-[8px] px-3 py-2">
                {chatError}
              </p>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendChat();
              }}
              className="flex gap-2 px-6 py-4 border-t border-[var(--ligne)]"
            >
              <input
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Écrivez votre message (Darija, Arabizi, AR ou FR)"
                aria-label="Message"
                autoComplete="off"
                className="flex-1 rounded-[8px] bg-[var(--panneau)] border border-[var(--ligne)] px-3 py-2.5 text-[15px] placeholder:text-[var(--gris)]"
              />
              <button
                type="submit"
                disabled={chatLoading || !input.trim()}
                className="rounded-[8px] bg-[var(--accent)] text-white px-[18px] font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer transition-opacity"
              >
                Envoyer
              </button>
            </form>
          </>
        )}

        {/* JOURNEY VIEW */}
        {tab === "journey" && (
          <div className="flex-1 overflow-y-auto p-6">
            <div className="mx-auto max-w-3xl space-y-4">
              <div className="flex flex-wrap gap-2">
                <input
                  value={journeyQuery}
                  onChange={(e) => setJourneyQuery(e.target.value)}
                  placeholder="Nom de la démarche (ex: certificat de residence)"
                  className="flex-1 min-w-[220px] rounded-[8px] bg-[var(--panneau)] border border-[var(--ligne)] px-3.5 py-2 text-sm"
                />
                <select
                  value={journeyLang}
                  onChange={(e) => setJourneyLang(e.target.value)}
                  className="rounded-[8px] border border-[var(--ligne)] bg-[var(--panneau)] px-3 py-2 text-sm"
                >
                  <option value="fr">Français</option>
                  <option value="ar">Arabe</option>
                  <option value="darija_ar">Darija (AR)</option>
                  <option value="darija_arabizi">Darija (Arabizi)</option>
                </select>
                <button
                  onClick={() => void runJourney()}
                  disabled={journeyLoading}
                  className="rounded-[8px] bg-[var(--accent)] text-white px-4 py-2 text-sm font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {journeyLoading ? "Génération…" : "Générer"}
                </button>
              </div>

              {journeyError && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-[8px] px-3 py-2">
                  {journeyError}
                </p>
              )}

              {journeyRes?.journey && (
                <div className="rounded-xl border border-[var(--ligne)] bg-[var(--fond)] p-5 space-y-4">
                  <div>
                    <span className="text-xs font-medium text-[var(--accent)]">
                      {journeyRes.journey.organization}
                    </span>
                    <h2 className="text-lg font-bold">{journeyRes.journey.title}</h2>
                    <p className="mt-1 text-sm text-[var(--gris)]">
                      {journeyRes.journey.summary}
                    </p>
                  </div>

                  {journeyRes.journey.requiredDocuments.length > 0 && (
                    <div>
                      <h3 className="text-sm font-bold mb-2">Pièces requises</h3>
                      <div className="space-y-2">
                        {journeyRes.journey.requiredDocuments.map((doc) => (
                          <label
                            key={doc}
                            className="flex items-start gap-2.5 text-sm cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={Boolean(checkedDocs[doc])}
                              onChange={(e) =>
                                setCheckedDocs((prev) => ({
                                  ...prev,
                                  [doc]: e.target.checked,
                                }))
                              }
                              className="mt-1 accent-[var(--accent)]"
                            />
                            <span
                              className={
                                checkedDocs[doc]
                                  ? "line-through text-[var(--gris)]"
                                  : ""
                              }
                            >
                              {doc}
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>
                  )}

                  {journeyRes.journey.steps.length > 0 && (
                    <div>
                      <h3 className="text-sm font-bold mb-2">Étapes</h3>
                      <ol className="space-y-2">
                        {journeyRes.journey.steps.map((s, idx) => (
                          <li
                            key={s.id}
                            className="rounded-[8px] bg-[var(--panneau)] border border-[var(--ligne)] p-3 text-sm"
                          >
                            <span className="font-bold text-[var(--accent)]">
                              {idx + 1}. {s.title}
                            </span>
                            <p className="text-[var(--gris)] mt-0.5">{s.detail}</p>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* EXPLAIN VIEW */}
        {tab === "explain" && (
          <div className="flex-1 overflow-y-auto p-6">
            <div className="mx-auto max-w-3xl space-y-4">
              <textarea
                rows={5}
                value={explainText}
                onChange={(e) => setExplainText(e.target.value)}
                placeholder="Collez un extrait administratif (sans données personnelles : CIN, téléphone, email)…"
                className="w-full rounded-[8px] border border-[var(--ligne)] bg-[var(--panneau)] p-3 text-sm"
              />
              <div className="flex items-center justify-between gap-2">
                <select
                  value={explainLang}
                  onChange={(e) => setExplainLang(e.target.value)}
                  className="rounded-[8px] border border-[var(--ligne)] bg-[var(--panneau)] px-3 py-2 text-sm"
                >
                  <option value="fr">Français</option>
                  <option value="ar">Arabe</option>
                  <option value="darija_ar">Darija (AR)</option>
                  <option value="darija_arabizi">Darija (Arabizi)</option>
                </select>
                <button
                  onClick={() => void runExplain()}
                  disabled={explainLoading || !explainText.trim()}
                  className="rounded-[8px] bg-[var(--accent)] text-white px-4 py-2 text-sm font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {explainLoading ? "Analyse…" : "Expliquer simplement"}
                </button>
              </div>

              {explainError && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-[8px] px-3 py-2">
                  {explainError}
                </p>
              )}

              {explainRes && (
                <div className="rounded-xl border border-[var(--ligne)] bg-[var(--fond)] p-5 space-y-3 text-sm">
                  <h3 className="font-bold">Résumé</h3>
                  <p>{explainRes.summary}</p>
                  <h3 className="font-bold pt-2">Explication simple</h3>
                  <p>{explainRes.simpleExplanation}</p>
                  {explainRes.glossary?.length > 0 && (
                    <div className="pt-2">
                      <h3 className="font-bold mb-2">Glossaire</h3>
                      <dl className="space-y-2">
                        {explainRes.glossary.map((g) => (
                          <div
                            key={g.term}
                            className="rounded-[8px] bg-[var(--panneau)] border border-[var(--ligne)] p-2.5"
                          >
                            <dt className="font-bold text-[var(--accent)]">
                              {g.term}
                            </dt>
                            <dd className="text-[var(--gris)] text-xs mt-0.5">
                              {g.meaning}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* SOURCES VIEW */}
        {tab === "sources" && (
          <div className="flex-1 overflow-y-auto p-6">
            <div className="mx-auto max-w-4xl grid gap-3 sm:grid-cols-2">
              {sources.map((s) => (
                <a
                  key={s.id}
                  href={s.officialUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-xl border border-[var(--ligne)] bg-[var(--fond)] p-4 hover:bg-[var(--doux)] transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[var(--accent)]">
                      {s.verified ? "Vérifiée" : "En attente"}
                    </span>
                    <span className="text-[var(--gris)]">{s.domain}</span>
                  </div>
                  <h3 className="mt-2 font-bold text-sm">{s.name}</h3>
                  <p className="text-xs text-[var(--gris)] mt-0.5">
                    {s.organization}
                  </p>
                  <p className="text-xs text-[var(--accent)] mt-2 truncate">
                    {s.officialUrl}
                  </p>
                </a>
              ))}
            </div>
          </div>
        )}

        {/* ADMIN VIEW */}
        {tab === "admin" && (
          <div className="flex-1 overflow-y-auto p-6">
            <div className="mx-auto max-w-4xl">
              <AdminPanel onDataChange={refreshPublic} />
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
