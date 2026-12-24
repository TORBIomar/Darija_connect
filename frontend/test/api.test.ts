import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, ApiError } from "../lib/api";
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
