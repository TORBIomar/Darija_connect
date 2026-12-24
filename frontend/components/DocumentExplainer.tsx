"use client";

import { useRef, useState } from "react";
import { api, errorMessage, type ExplainResponse } from "../lib/api";
import { useStored } from "../lib/useStored";
import { LanguageSelect } from "./LanguageSelect";
import { ErrorNote, FieldError } from "./Page";

const MAX_FILE_MB = 8;
const FILE_TYPES = ["application/pdf", "text/html", "text/plain"];

function fileProblem(file: File | null): string | null {
  if (!file) return "Choisissez un fichier.";
  if (!FILE_TYPES.includes(file.type)) return "Choisissez un fichier PDF, HTML ou TXT.";
  if (file.size > MAX_FILE_MB * 1024 * 1024) {
    return `Choisissez un fichier de moins de ${MAX_FILE_MB} Mo.`;
  }
  return null;
}

export function DocumentExplainer() {
  const [mode, setMode] = useState<"text" | "file">("text");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [question, setQuestion] = useState("");
  const [language, setLanguage] = useStored("dc_document_language", "fr");
  const [inputError, setInputError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ExplainResponse | null>(null);
  const textField = useRef<HTMLTextAreaElement>(null);
  const fileField = useRef<HTMLInputElement>(null);

  async function explain() {
    if (loading) return;
    const problem =
      mode === "file"
        ? fileProblem(file)
        : text.trim().length < 20
          ? "Collez au moins une phrase complète du document."
          : null;
    if (problem) {
      setInputError(problem);
      (mode === "file" ? fileField : textField).current?.focus();
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const asked = question.trim() || undefined;
      setResult(
        mode === "file" && file
          ? await api.explainFile(file, language, asked)
          : await api.explainText(text.trim(), language, asked),
      );
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mt-6 grid gap-10 lg:grid-cols-2">
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void explain();
        }}
        className="space-y-5"
      >
        <fieldset>
          <legend className="font-medium">Votre document</legend>
          <div className="mt-1 flex gap-6">
            {(
              [
                ["text", "Coller le texte"],
                ["file", "Envoyer un fichier"],
              ] as const
            ).map(([value, label]) => (
              <label key={value} className="flex min-h-11 items-center gap-2">
                <input
                  type="radio"
                  name="mode"
                  checked={mode === value}
                  onChange={() => {
                    setMode(value);
                    setInputError(null);
                  }}
                  className="size-5 accent-cachet"
                />
                {label}
              </label>
            ))}
          </div>

          {mode === "text" ? (
            <textarea
              ref={textField}
              rows={8}
              maxLength={30000}
              value={text}
              dir="auto"
              aria-label="Texte du document"
              aria-invalid={inputError ? true : undefined}
              aria-describedby="document-aide document-erreur"
              onChange={(e) => {
                setText(e.target.value);
                setInputError(null);
              }}
              className="champ mt-1 block"
            />
          ) : (
            <input
              ref={fileField}
              type="file"
              accept=".pdf,.html,.htm,.txt"
              aria-label="Fichier du document"
              aria-invalid={inputError ? true : undefined}
              aria-describedby="document-aide document-erreur"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setInputError(null);
              }}
              className="champ mt-1 file:me-3 file:border-0 file:bg-transparent file:font-medium file:text-cachet"
            />
          )}
          <FieldError id="document-erreur">{inputError}</FieldError>
          <p id="document-aide" className="mt-1.5 text-sm text-gris">
            Masquez d&apos;abord les CIN, téléphones, e-mails et RIB : un document qui en contient
            est refusé. Le texte est transmis au modèle d&apos;IA, sans être conservé ici.
            {mode === "file" && ` PDF, HTML ou TXT, ${MAX_FILE_MB} Mo au plus.`}
          </p>
        </fieldset>

        <div>
          <label htmlFor="question-document" className="mb-1 block font-medium">
            Une question précise ? <span className="font-normal text-gris">(facultatif)</span>
          </label>
          <input
            id="question-document"
            value={question}
            dir="auto"
            maxLength={500}
            autoComplete="off"
            onChange={(e) => setQuestion(e.target.value)}
            className="champ"
          />
        </div>

        <div className="flex flex-wrap items-end gap-4">
          <div className="min-w-48 flex-1">
            <label htmlFor="langue-document" className="mb-1 block font-medium">
              Langue de l&apos;explication
            </label>
            <LanguageSelect id="langue-document" value={language} onChange={setLanguage} />
          </div>
          <button type="submit" className="bouton" aria-disabled={loading}>
            {loading ? "Lecture…" : "Expliquer le document"}
          </button>
        </div>
      </form>

      <div aria-live="polite">
        {error ? (
          <ErrorNote onRetry={() => void explain()}>{error}</ErrorNote>
        ) : result?.status === "PII_WARNING" ? (
          <ErrorNote>{result.simpleExplanation}</ErrorNote>
        ) : result ? (
          <Explanation result={result} />
        ) : (
          <p className="max-w-[45ch] text-gris lg:pt-8">
            L&apos;explication s&apos;affichera ici, avec le sens des mots administratifs.
          </p>
        )}
      </div>
    </div>
  );
}

function Explanation({ result }: { result: ExplainResponse }) {
  return (
    <article className="space-y-6 bg-feuille p-5 md:p-7">
      {result.answerToQuestion && (
        <section>
          <h2 className="text-lg font-semibold">Réponse à votre question</h2>
          <p dir="auto" className="mt-1">
            {result.answerToQuestion}
          </p>
        </section>
      )}
      <section>
        <h2 className="text-lg font-semibold">En bref</h2>
        <p dir="auto" className="mt-1">
          {result.summary}
        </p>
      </section>
      <section>
        <h2 className="text-lg font-semibold">Ce que cela veut dire</h2>
        <p dir="auto" className="mt-1 whitespace-pre-wrap">
          {result.simpleExplanation}
        </p>
      </section>
      {result.glossary.length > 0 && (
        <section>
          <h2 className="text-lg font-semibold">Les mots à connaître</h2>
          <dl className="mt-2 divide-y divide-trait border-y border-trait">
            {result.glossary.map((entry) => (
              <div key={entry.term} className="py-2.5" dir="auto">
                <dt className="font-medium">{entry.term}</dt>
                <dd className="text-gris">{entry.meaning}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {result.disclaimer && <p className="text-sm text-gris">{result.disclaimer}</p>}
    </article>
  );
}
