import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, ApiError, askQuestion } from "../lib/api";
import { getSessionId } from "../lib/session";

const SESSION = "5f0c5b52-9f0e-4c39-8a43-0d7a3a1f7a10";

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => void data.delete(key),
    setItem: (key, value) => void data.set(key, value),
  };
}

function respond(body: unknown, status = 200) {
  const fetchMock = vi.fn(
    async (url: string, init: RequestInit) => {
      void url;
      void init;
      return new Response(JSON.stringify(body), { status });
    },
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => vi.stubGlobal("localStorage", memoryStorage()));
afterEach(() => vi.unstubAllGlobals());

describe("session anonyme", () => {
  it("garde la session créée et la réutilise ensuite", async () => {
    const first = respond({ id: "c1", sessionId: SESSION });
    await api.createConversation();
    expect(JSON.parse(String(first.mock.calls[0][1].body))).toEqual({});
    expect(getSessionId()).toBe(SESSION);

    const second = respond({ id: "c2", sessionId: SESSION });
    await api.createConversation();
    expect(JSON.parse(String(second.mock.calls[0][1].body))).toEqual({
      sessionId: SESSION,
    });
  });

  it("envoie la session en en-tête, jamais dans l'URL", async () => {
    localStorage.setItem("dc_session", SESSION);
    const fetchMock = respond([]);
    await api.listConversations();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).not.toContain(SESSION);
    expect(new Headers(init.headers).get("x-session-id")).toBe(SESSION);
  });

  it("reste utilisable quand le navigateur bloque le stockage", async () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    });
    respond({ id: "c1", sessionId: SESSION });
    await api.createConversation();
    expect(getSessionId()).toBe(SESSION);
  });
});

describe("erreurs", () => {
  it("reprend le message et le code du serveur", async () => {
    respond({ message: ["Trop court", "Trop long"] }, 400);
    await expect(api.sources()).rejects.toMatchObject({
      status: 400,
      message: "Trop court, Trop long",
    });
  });

  it("explique une panne réseau et ce qu'il faut faire", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );
    const error = await api.sources().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).message).toBe(
      "Le service ne répond pas. Vérifiez votre connexion, puis réessayez.",
    );
  });
});

describe("envoi d'une question", () => {
  const answer = { messageId: "m1", status: "ANSWERED", answer: "Réponse." };

  /** Répond dans l'ordre et note chaque appel. */
  function script(...replies: Array<[number, unknown]>) {
    const calls: string[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      calls.push(`${init.method} ${url.split("/api/v1")[1]}`);
      const [status, body] = replies[calls.length - 1];
      return new Response(JSON.stringify(body), { status });
    });
    return calls;
  }

  it("continue la discussion ouverte", async () => {
    const calls = script([201, answer]);
    const sent = await askQuestion("c1", "Question ?", "auto");
    expect(sent).toMatchObject({ conversationId: "c1", restarted: false, response: answer });
    expect(calls).toEqual(["POST /conversations/c1/messages"]);
  });

  it("ouvre une nouvelle discussion quand l'ancienne a expiré", async () => {
    const calls = script(
      [404, { message: "Conversation introuvable." }],
      [201, { id: "c2", sessionId: SESSION }],
      [201, answer],
    );
    const created = vi.fn();
    const sent = await askQuestion("c1", "Question ?", "auto", created);
    expect(sent).toMatchObject({ conversationId: "c2", restarted: true, response: answer });
    expect(created).toHaveBeenCalledWith("c2", true);
    expect(calls).toEqual([
      "POST /conversations/c1/messages",
      "POST /conversations",
      "POST /conversations/c2/messages",
    ]);
  });

  it("ne recommence pas pour une autre erreur", async () => {
    const calls = script([503, { message: "panne" }]);
    await expect(askQuestion("c1", "Question ?", "auto")).rejects.toMatchObject({ status: 503 });
    expect(calls).toHaveLength(1);
  });
});
