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
    latencyMs?: number;
    uncertaintyNote?: string;
    citations?: Citation[];
    followUps?: string[];
  }>;
}

export interface MessageResponse {
  messageId: string;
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
  latencyMs?: number;
}

export interface JourneyResponse {
  status: "READY" | "INSUFFICIENT_SOURCES";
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
  createdAt?: string;
  source?: { name: string; organization: string; officialUrl: string };
  _count?: { chunks: number };
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const isFormData = init?.body instanceof FormData;
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      ...(isFormData ? {} : { "Content-Type": "application/json" }),
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    let msg = `Erreur HTTP ${res.status}`;
    try {
      const data = (await res.json()) as { message?: string | string[] };
      if (data?.message) {
        msg = Array.isArray(data.message) ? data.message.join(", ") : data.message;
      }
    } catch {}
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => req<HealthResponse>("/health"),
  sources: () => req<SourceItem[]>("/sources"),
  listConversations: () => req<ConversationSummary[]>("/conversations"),
  getConversation: (id: string) => req<ConversationDetail>(`/conversations/${id}`),
  createConversation: () =>
    req<{ id: string }>("/conversations", { method: "POST", body: "{}" }),
  deleteConversation: (id: string) =>
    req<{ deleted?: boolean; id?: string }>(`/conversations/${id}`, {
      method: "DELETE",
    }),
  sendMessage: (convId: string, content: string) =>
    req<MessageResponse>(`/conversations/${convId}/messages`, {
      method: "POST",
      body: JSON.stringify({ content }),
    }),
  generateJourney: (query: string, targetLang: string) =>
    req<JourneyResponse>("/journeys/generate", {
      method: "POST",
      body: JSON.stringify({ query, targetLang }),
    }),
  explainText: (content: string, targetLang: string) =>
    req<ExplainResponse>("/documents/explain", {
      method: "POST",
      body: JSON.stringify({ content, targetLang }),
    }),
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
