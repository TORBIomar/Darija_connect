import { getSessionId, saveSessionId } from "./session";

export const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";

export interface HealthResponse {
  status: string;
  database: string;
  aiConfigured: {
    llm: boolean;
    llmModel: string;
    embeddings: boolean;
    embeddingModel: string;
  };
  voiceEnabled: boolean;
}

export interface Citation {
  chunkId: string;
  label: string;
  documentTitle: string;
  organization: string;
  officialUrl: string;
  similarityScore: number;
  excerpt: string;
}

export interface ConversationSummary {
  id: string;
  title?: string | null;
  createdAt?: string;
  updatedAt?: string;
  _count?: { messages: number };
}

export interface ConversationDetail extends ConversationSummary {
  messages?: Array<{
    id: string;
    role: "USER" | "ASSISTANT" | "user" | "assistant";
    content: string;
    status?: string;
    detectedLang?: string;
    direction?: "ltr" | "rtl";
    citations?: Citation[];
    followUps?: string[];
    uncertaintyNote?: string | null;
    feedback?: { helpful: boolean } | null;
  }>;
}

export interface MessageResponse {
  /** Absent quand le message a été refusé sans être enregistré. */
  messageId?: string;
  status:
    | "ANSWERED"
    | "CLARIFICATION"
    | "INSUFFICIENT_SOURCES"
    | "OUT_OF_SCOPE"
    | "PII_WARNING";
  answer: string;
  detectedLang: string;
  direction: "ltr" | "rtl";
  followUps?: string[];
  citations?: Citation[];
  uncertaintyNote?: string;
}

export interface JourneyResponse {
  status:
    | "READY"
    | "INSUFFICIENT_SOURCES"
    | "PII_WARNING"
    | "OUT_OF_SCOPE"
    | "CLARIFICATION";
  message?: string;
  journey: null | {
    title: string;
    organization: string;
    summary: string;
    conditions: string[];
    requiredDocuments: string[];
    steps: Array<{ id: string; title: string; detail: string }>;
    officialLinks: Array<{ label: string; url: string }>;
  };
}

export interface ExplainResponse {
  status: string;
  summary: string;
  simpleExplanation: string;
  glossary: Array<{ term: string; meaning: string }>;
  answerToQuestion?: string;
  disclaimer?: string;
}

export interface SourceItem {
  id: string;
  name: string;
  organization: string;
  officialUrl: string;
  domain: string;
  verified: boolean;
  collectedAt?: string;
  isStale?: boolean;
  indexedDocumentCount?: number;
}

export interface AnalyticsOverview {
  totalConversations: number;
  totalResponses: number;
  verifiedSourcesCount: number;
  indexedDocumentsCount: number;
  sourcedRatePercent: number | null;
  insufficientCount: number;
  outOfScopeCount: number;
  medianLatencyMs: number | null;
  p95LatencyMs: number | null;
  languageBreakdown: Record<string, number>;
  statusBreakdown: Record<string, number>;
  topOrganizations: Record<string, number>;
  feedbackCount: number;
  averageRating: number | null;
  helpfulRatePercent: number | null;
}

export interface AdminDocumentItem {
  id: string;
  title: string;
  language: string;
  mimeType: string;
  collectedAt?: string;
  source?: { name: string; organization: string; officialUrl: string };
  _count?: { chunks: number };
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function errorMessage(error: unknown): string {
  return error instanceof ApiError
    ? error.message
    : "Une erreur inattendue est survenue. Réessayez.";
}

async function req<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (!(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { ...init, headers });
  } catch {
    throw new ApiError(
      "Le service ne répond pas. Vérifiez votre connexion, puis réessayez.",
    );
  }

  if (!res.ok) {
    let message = "Le service a rencontré un problème. Réessayez dans un instant.";
    if (res.status === 429) {
      message = "Trop de demandes en peu de temps. Patientez une minute, puis réessayez.";
    } else {
      try {
        const data = (await res.json()) as { message?: string | string[] };
        if (data.message) {
          message = Array.isArray(data.message) ? data.message.join(", ") : data.message;
        }
      } catch {
        // Réponse sans JSON : le message par défaut suffit.
      }
    }
    throw new ApiError(message, res.status);
  }
  return res.json() as Promise<T>;
}

/** Requête sur les conversations : l'en-tête prouve qu'elles appartiennent à ce navigateur. */
function withSession(init: RequestInit = {}): RequestInit {
  const session = getSessionId();
  return session
    ? { ...init, headers: { ...init.headers, "x-session-id": session } }
    : init;
}

export const api = {
  health: () => req<HealthResponse>("/health"),
  sources: () => req<SourceItem[]>("/sources"),
  listConversations: () =>
    req<ConversationSummary[]>("/conversations", withSession()),
  getConversation: (id: string) =>
    req<ConversationDetail>(`/conversations/${id}`, withSession()),
  createConversation: async () => {
    const sessionId = getSessionId() ?? undefined;
    const created = await req<{ id: string; sessionId: string }>("/conversations", {
      method: "POST",
      body: JSON.stringify({ sessionId }),
    });
    saveSessionId(created.sessionId);
    return created;
  },
  deleteConversation: (id: string) =>
    req<{ deleted: boolean }>(
      `/conversations/${id}`,
      withSession({ method: "DELETE" }),
    ),
  sendMessage: (convId: string, content: string, preferredLang: string) =>
    req<MessageResponse>(
      `/conversations/${convId}/messages`,
      withSession({
        method: "POST",
        body: JSON.stringify({ content, preferredLang }),
      }),
    ),
  sendFeedback: (messageId: string, helpful: boolean) =>
    req<unknown>(
      "/feedback",
      withSession({
        method: "POST",
        body: JSON.stringify({ messageId, helpful, rating: helpful ? 5 : 1 }),
      }),
    ),
  generateJourney: (query: string, targetLang: string) =>
    req<JourneyResponse>("/journeys/generate", {
      method: "POST",
      body: JSON.stringify({ query, targetLang }),
    }),
  explainText: (content: string, targetLang: string, question?: string) =>
    req<ExplainResponse>("/documents/explain", {
      method: "POST",
      body: JSON.stringify({ content, targetLang, question }),
    }),
  explainFile: (file: File, targetLang: string, question?: string) => {
    const form = new FormData();
    form.append("file", file);
    form.append("targetLang", targetLang);
    if (question) form.append("question", question);
    return req<ExplainResponse>("/documents/explain-file", {
      method: "POST",
      body: form,
    });
  },
  analyticsOverview: (adminKey: string) =>
    req<AnalyticsOverview>("/analytics/overview", {
      headers: { "x-admin-api-key": adminKey },
    }),
  adminSources: (adminKey: string) =>
    req<SourceItem[]>("/admin/sources", {
      headers: { "x-admin-api-key": adminKey },
    }),
  adminDocuments: (adminKey: string) =>
    req<AdminDocumentItem[]>("/admin/documents", {
      headers: { "x-admin-api-key": adminKey },
    }),
  ingestPdf: (
    adminKey: string,
    payload: { file: File; sourceId: string; title: string; language: string },
  ) => {
    const fd = new FormData();
    fd.append("file", payload.file);
    fd.append("sourceId", payload.sourceId);
    fd.append("title", payload.title);
    fd.append("language", payload.language);
    return req<AdminDocumentItem>("/admin/documents/ingest", {
      method: "POST",
      headers: { "x-admin-api-key": adminKey },
      body: fd,
    });
  },
  deleteDocument: (adminKey: string, id: string) =>
    req<{ deleted?: boolean; id?: string }>(`/admin/documents/${id}`, {
      method: "DELETE",
      headers: { "x-admin-api-key": adminKey },
    }),
};

/**
 * Envoie une question. Une discussion expirée ou supprimée dans un autre onglet
 * n'existe plus côté serveur : la question en ouvre alors une nouvelle.
 */
export async function askQuestion(
  conversationId: string | null,
  content: string,
  language: string,
  onCreated?: (id: string, restarted: boolean) => void,
) {
  if (conversationId) {
    try {
      const response = await api.sendMessage(conversationId, content, language);
      return { conversationId, restarted: false, response };
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 404)) throw e;
    }
  }
  const restarted = conversationId !== null;
  const { id } = await api.createConversation();
  onCreated?.(id, restarted);
  const response = await api.sendMessage(id, content, language);
  return { conversationId: id, restarted, response };
}
