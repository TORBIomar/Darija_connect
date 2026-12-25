"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, askQuestion, errorMessage, type ConversationSummary } from "../lib/api";
import { isArabic } from "../lib/labels";
import { useStored } from "../lib/useStored";
import { Answer, type AnswerItem } from "./Answer";
import { ConfirmDialog } from "./ConfirmDialog";
import { ConversationList } from "./ConversationList";
import { LanguageSelect } from "./LanguageSelect";
import { BilingualTitle, ErrorNote, FieldError } from "./Page";
import { ThemeButton } from "./ThemeButton";

type Turn = { kind: "question"; id: string; text: string } | ({ kind: "answer" } & AnswerItem);

const EXAMPLES = [
  "بغيت نخرج شهادة السكنى، شنو الوراق؟",
  "ch7al khass wra9 l 3a9d zdiyad?",
  "Comment faire une légalisation de signature ?",
];

export function Assistant() {
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [current, setCurrent] = useState<{ id: string | null; title: string | null }>({
    id: null,
    title: null,
  });
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [draftError, setDraftError] = useState<string | null>(null);
  const [language, setLanguage] = useStored("dc_answer_language", "auto");
  const [waiting, setWaiting] = useState(false);
  const [failure, setFailure] = useState<{ message: string; retry: () => void } | null>(null);
  const [toDelete, setToDelete] = useState<ConversationSummary | null>(null);

  // Change à chaque changement de discussion : une réponse tardive est alors ignorée.
  const view = useRef(0);
  const input = useRef<HTMLTextAreaElement>(null);
  const history = useRef<HTMLDialogElement>(null);
  const end = useRef<HTMLDivElement>(null);

  const refreshList = useCallback(() => {
    api
      .listConversations()
      .then(setConversations)
      .catch(() => {
        // L'historique est secondaire : la question reste possible sans lui.
      });
  }, []);

  useEffect(refreshList, [refreshList]);

  useEffect(() => {
    if (turns.length > 0) end.current?.scrollIntoView({ block: "end" });
  }, [turns, waiting, failure]);

  function startNew() {
    view.current += 1;
    setCurrent({ id: null, title: null });
    setTurns([]);
    setFailure(null);
    setWaiting(false);
    history.current?.close();
    input.current?.focus();
  }

  async function open(conversation: ConversationSummary) {
    const opened = ++view.current;
    history.current?.close();
    setCurrent({ id: conversation.id, title: conversation.title ?? null });
    setTurns([]);
    setFailure(null);
    setWaiting(true);
    try {
      const detail = await api.getConversation(conversation.id);
      if (view.current !== opened) return;
      setTurns(
        (detail.messages ?? []).map((m) =>
          m.role.toUpperCase() === "USER"
            ? { kind: "question", id: m.id, text: m.content }
            : {
                kind: "answer",
                id: m.id,
                messageId: m.id,
                text: m.content,
                direction: m.direction ?? "ltr",
                status: m.status,
                citations: m.citations ?? [],
                followUps: m.followUps ?? [],
                note: m.uncertaintyNote ?? undefined,
                helpful: m.feedback?.helpful,
              },
        ),
      );
    } catch (e) {
      if (view.current !== opened) return;
      setFailure({ message: errorMessage(e), retry: () => void open(conversation) });
    } finally {
      if (view.current === opened) setWaiting(false);
    }
  }

  async function send(text: string) {
    const asked = view.current;
    setFailure(null);
    setWaiting(true);
    try {
      const { response: res } = await askQuestion(current.id, text, language, (id, restarted) => {
        if (view.current !== asked) return;
        setCurrent({ id, title: text });
        // L'ancienne discussion n'existe plus : seule la question posée est reprise.
        if (restarted) setTurns((previous) => previous.slice(-1));
      });
      refreshList();
      if (view.current !== asked) return;
      setTurns((previous) => [
        ...previous,
        {
          kind: "answer",
          id: res.messageId ?? crypto.randomUUID(),
          messageId: res.messageId,
          text: res.answer,
          direction: res.direction,
          status: res.status,
          citations: res.citations ?? [],
          followUps: res.followUps ?? [],
          note: res.uncertaintyNote,
        },
      ]);
    } catch (e) {
      if (view.current !== asked) return;
      setFailure({ message: errorMessage(e), retry: () => void send(text) });
    } finally {
      if (view.current === asked) setWaiting(false);
    }
  }

  function ask(text: string) {
    if (waiting) return;
    const question = text.trim();
    if (question.length < 2) {
      setDraftError("Écrivez votre question avant de l'envoyer.");
      input.current?.focus();
      return;
    }
    setDraft("");
    setDraftError(null);
    setTurns((previous) => [
      ...previous,
      { kind: "question", id: crypto.randomUUID(), text: question },
    ]);
    void send(question);
  }

  async function remove(conversation: ConversationSummary) {
    try {
      await api.deleteConversation(conversation.id);
      if (current.id === conversation.id) startNew();
      refreshList();
    } catch (e) {
      setFailure({ message: errorMessage(e), retry: () => void remove(conversation) });
    }
  }

  const list = (
    <ConversationList
      conversations={conversations}
      currentId={current.id}
      onOpen={(c) => void open(c)}
      onDelete={setToDelete}
      onNew={startNew}
    />
  );
  const empty = turns.length === 0 && !waiting && !failure;

  return (
    <div className="grid h-full md:grid-cols-[17rem_minmax(0,1fr)]">
      <aside
        aria-label="Discussions"
        className="hidden min-h-0 overflow-y-auto border-e border-trait md:block"
      >
        {list}
      </aside>

      <div className="flex min-h-0 min-w-0 flex-col bg-feuille">
        <div className="flex items-center justify-between gap-1 border-b border-trait px-4 py-1.5 md:hidden">
          <span className="font-semibold">DarijaConnect</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              className="lien min-h-11 whitespace-nowrap px-1"
              onClick={() => history.current?.showModal()}
            >
              Mes discussions
            </button>
            <ThemeButton iconOnly className="-me-3" />
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-5xl px-4 py-6 md:px-8 md:py-10">
            {empty ? (
              <>
                <BilingualTitle fr="Poser une question" ar="طرح سؤال" />
                <p className="mt-5 max-w-[60ch] text-gris">
                  Écrivez comme vous parlez, en darija, en arabe ou en français. La réponse
                  s&apos;appuie sur des documents officiels, que vous pouvez relire.
                </p>
                <h2 className="mt-8 font-semibold">Par exemple</h2>
                <ul className="mt-2 divide-y divide-trait border-y border-trait">
                  {EXAMPLES.map((example) => (
                    <li key={example}>
                      <button
                        type="button"
                        dir={isArabic(example) ? "rtl" : "ltr"}
                        lang={isArabic(example) ? "ar" : undefined}
                        onClick={() => ask(example)}
                        className="block min-h-12 w-full px-1 py-2.5 text-start text-lg text-cachet hover:bg-papier"
                      >
                        {example}
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <>
                <h1 className="sr-only">{current.title ?? "Votre question"}</h1>
                <div className="space-y-8" aria-live="polite">
                  {turns.map((turn) =>
                    turn.kind === "question" ? (
                      <div
                        key={turn.id}
                        className="border-t-2 border-encre pt-5 first:border-t-0 first:pt-0"
                      >
                        <h2
                          dir={isArabic(turn.text) ? "rtl" : "ltr"}
                          className="max-w-[48ch] text-xl font-semibold leading-snug [overflow-wrap:anywhere] rtl:ml-auto"
                        >
                          {turn.text}
                        </h2>
                      </div>
                    ) : (
                      <Answer key={turn.id} item={turn} onAsk={ask} />
                    ),
                  )}
                  {waiting && (
                    <p role="status" className="text-gris">
                      {turns.length === 0
                        ? "Ouverture de la discussion…"
                        : "Recherche dans les documents officiels…"}
                    </p>
                  )}
                  {failure && <ErrorNote onRetry={failure.retry}>{failure.message}</ErrorNote>}
                </div>
              </>
            )}
            <div ref={end} />
          </div>
        </div>

        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            ask(draft);
          }}
          className="shrink-0 border-t border-trait bg-feuille"
        >
          <div className="mx-auto max-w-5xl px-4 py-3 md:px-8 md:py-4">
            <label htmlFor="question" className="font-medium">
              Votre question
            </label>
            <textarea
              id="question"
              ref={input}
              rows={2}
              maxLength={2000}
              value={draft}
              dir="auto"
              aria-invalid={draftError ? true : undefined}
              aria-describedby="question-aide question-erreur"
              onChange={(e) => {
                setDraft(e.target.value);
                setDraftError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  ask(draft);
                }
              }}
              className="champ mt-1 block resize-none"
            />
            <FieldError id="question-erreur">{draftError}</FieldError>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
              <p id="question-aide" className="text-sm text-gris">
                Sans CIN, téléphone ni RIB.
              </p>
              <div className="flex max-w-full flex-1 items-center justify-end gap-3">
                <label htmlFor="langue-reponse" className="sr-only">
                  Langue de la réponse
                </label>
                <LanguageSelect
                  id="langue-reponse"
                  allowAuto
                  value={language}
                  onChange={setLanguage}
                  className="w-auto min-w-40 max-w-52"
                />
                <button type="submit" className="bouton" aria-disabled={waiting}>
                  Envoyer
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>

      <dialog
        ref={history}
        aria-label="Mes discussions"
        className="m-0 h-dvh max-h-none w-full max-w-none bg-papier text-encre md:hidden"
      >
        <div className="flex justify-end px-4 pt-2">
          <button
            type="button"
            className="lien min-h-11 px-1"
            onClick={() => history.current?.close()}
          >
            Fermer
          </button>
        </div>
        {list}
      </dialog>

      {toDelete && (
        <ConfirmDialog
          title={`Supprimer « ${toDelete.title ?? "cette discussion"} » ?`}
          detail="Les questions et les réponses seront effacées définitivement."
          confirmLabel="Supprimer la discussion"
          onConfirm={() => void remove(toDelete)}
          onClose={() => setToDelete(null)}
        />
      )}
    </div>
  );
}
