import { ConfigService } from '@nestjs/config';
import {
  OpenAiCompatibleEmbeddingProvider,
  OpenAiCompatibleLlmProvider,
} from '../src/modules/ai-orchestration/openai-compatible.provider';

const GEMINI = 'https://generativelanguage.googleapis.com/v1beta/openai';

describe('fournisseurs compatibles OpenAI', () => {
  const realFetch = global.fetch;
  let requests: Array<{
    url: string;
    headers: Record<string, string>;
    body: Record<string, unknown>;
  }>;

  beforeEach(() => {
    requests = [];
    global.fetch = ((url: string, init: RequestInit) => {
      const body = JSON.parse(init.body as string) as Record<string, unknown>;
      requests.push({
        url,
        headers: init.headers as Record<string, string>,
        body,
      });
      const reply = url.endsWith('/embeddings')
        ? { data: [{ index: 0, embedding: [1, 0] }] }
        : { choices: [{ message: { content: '{}' } }] };
      return Promise.resolve(new Response(JSON.stringify(reply)));
    }) as typeof fetch;
  });

  afterEach(() => {
    global.fetch = realFetch;
  });

  // Les valeurs passent avant celles de l'environnement de la machine.
  const config = (values: Record<string, string>) =>
    ({ get: (key: string) => values[key] }) as unknown as ConfigService;

  const ask = (values: Record<string, string>) =>
    new OpenAiCompatibleLlmProvider(
      config({ LLM_API_KEY: 'cle-de-test', LLM_MODEL: 'modele', ...values }),
    ).generate({
      jsonMode: true,
      messages: [{ role: 'user', content: 'Bonjour' }],
    });

  it("n'envoie que les reglages choisis", async () => {
    await ask({ LLM_BASE_URL: GEMINI });
    expect(requests[0].url).toBe(`${GEMINI}/chat/completions`);
    expect(requests[0].body).toEqual({
      model: 'modele',
      messages: [{ role: 'user', content: 'Bonjour' }],
      max_tokens: 8000,
      response_format: { type: 'json_object' },
    });
  });

  it("transmet l'effort de raisonnement et la temperature demandes", async () => {
    await ask({
      LLM_BASE_URL: `${GEMINI}/`,
      LLM_REASONING_EFFORT: 'low',
      LLM_TEMPERATURE: '0',
    });
    expect(requests[0].body).toMatchObject({
      reasoning_effort: 'low',
      temperature: 0,
    });
  });

  it('nomme la limite de jetons comme OpenAI la demande', async () => {
    await ask({ LLM_BASE_URL: 'https://api.openai.com/v1' });
    expect(requests[0].body).toHaveProperty('max_completion_tokens', 8000);
    expect(requests[0].body).not.toHaveProperty('max_tokens');
  });

  describe('modeles de secours', () => {
    const values = {
      LLM_BASE_URL: GEMINI,
      LLM_API_KEY: 'cle-de-test',
      LLM_MODEL: 'principal',
      LLM_FALLBACK_MODELS: 'secours-1, secours-2',
    };
    const messages = [{ role: 'user' as const, content: 'Bonjour' }];

    /** Repond selon le modele demande : un statut, ou une panne reseau. */
    const serve = (replies: Record<string, number | 'panne'>) => {
      global.fetch = ((url: string, init: RequestInit) => {
        const body = JSON.parse(init.body as string) as { model: string };
        requests.push({ url, headers: {}, body });
        const reply = replies[body.model] ?? 200;
        if (reply === 'panne') return Promise.reject(new Error('timeout'));
        return Promise.resolve(
          new Response(
            JSON.stringify({ choices: [{ message: { content: body.model } }] }),
            { status: reply },
          ),
        );
      }) as typeof fetch;
    };
    const asked = () => requests.map((r) => r.body.model);

    it('passe au suivant quand un modele est sature ou ne repond pas', async () => {
      serve({ principal: 503, 'secours-1': 'panne' });
      const llm = new OpenAiCompatibleLlmProvider(config(values));
      await expect(llm.generate({ messages })).resolves.toBe('secours-2');
      expect(asked()).toEqual(['principal', 'secours-1', 'secours-2']);
    });

    it('laisse de cote un modele sature, puis le reessaie', async () => {
      serve({ principal: 503 });
      const llm = new OpenAiCompatibleLlmProvider(config(values));
      await llm.generate({ messages });
      requests = [];
      await llm.generate({ messages });
      expect(asked()).toEqual(['secours-1']);

      const now = Date.now();
      const clock = jest.spyOn(Date, 'now').mockReturnValue(now + 10 * 60_000);
      requests = [];
      serve({});
      await expect(llm.generate({ messages })).resolves.toBe('principal');
      clock.mockRestore();
    });

    it('lance le suivant sans attendre un modele trop lent', async () => {
      jest.useFakeTimers();
      try {
        const aborted: string[] = [];
        global.fetch = ((url: string, init: RequestInit) => {
          const body = JSON.parse(init.body as string) as { model: string };
          requests.push({ url, headers: {}, body });
          if (body.model === 'principal') {
            return new Promise((_, reject) =>
              init.signal!.addEventListener('abort', () => {
                aborted.push(body.model);
                reject(new Error('abandon'));
              }),
            );
          }
          return Promise.resolve(
            new Response(
              JSON.stringify({
                choices: [{ message: { content: body.model } }],
              }),
            ),
          );
        }) as typeof fetch;
        const llm = new OpenAiCompatibleLlmProvider(config(values));
        const answer = llm.generate({ messages });
        await jest.advanceTimersByTimeAsync(5_000);
        expect(asked()).toEqual(['principal']);
        await jest.advanceTimersByTimeAsync(2_000);
        await expect(answer).resolves.toBe('secours-1');
        expect(aborted).toEqual(['principal']);
      } finally {
        jest.useRealTimers();
      }
    });

    it('retente les modeles satures pendant qu’un autre reste muet', async () => {
      jest.useFakeTimers();
      try {
        let calls = 0;
        global.fetch = ((url: string, init: RequestInit) => {
          const body = JSON.parse(init.body as string) as { model: string };
          requests.push({ url, headers: {}, body });
          if (body.model === 'secours-2') {
            return new Promise((_, reject) =>
              init.signal!.addEventListener('abort', () =>
                reject(new Error('abandon')),
              ),
            );
          }
          const status = ++calls > 2 ? 200 : 503;
          return Promise.resolve(
            new Response(
              JSON.stringify({
                choices: [{ message: { content: body.model } }],
              }),
              { status },
            ),
          );
        }) as typeof fetch;
        const llm = new OpenAiCompatibleLlmProvider(config(values));
        let answer: string | undefined;
        void llm.generate({ messages }).then(
          (value) => (answer = value),
          () => undefined,
        );
        await jest.advanceTimersByTimeAsync(10_000);
        expect(answer).toBe('principal');
      } finally {
        jest.useRealTimers();
      }
    });

    it('refait un tour quand tous les modeles sont satures', async () => {
      jest.useFakeTimers();
      try {
        const replies = { principal: 503, 'secours-1': 503, 'secours-2': 503 };
        serve(replies);
        const llm = new OpenAiCompatibleLlmProvider(config(values));
        const answer = llm.generate({ messages });
        await jest.advanceTimersByTimeAsync(100);
        expect(asked()).toHaveLength(3);
        replies['secours-1'] = 200;
        await jest.advanceTimersByTimeAsync(5_000);
        await expect(answer).resolves.toBe('secours-1');
      } finally {
        jest.useRealTimers();
      }
    });

    it('n’essaie pas les autres modeles quand la cle est refusee', async () => {
      serve({ principal: 401 });
      const llm = new OpenAiCompatibleLlmProvider(config(values));
      await expect(llm.generate({ messages })).rejects.toMatchObject({
        detail: expect.stringContaining('401'),
      });
      expect(asked()).toEqual(['principal']);
    });
  });

  it('reprend la cle et l’adresse du modele quand celles des embeddings sont vides', async () => {
    await new OpenAiCompatibleEmbeddingProvider(
      config({
        LLM_BASE_URL: GEMINI,
        LLM_API_KEY: 'cle-de-test',
        EMBEDDING_BASE_URL: '',
        EMBEDDING_API_KEY: '',
        EMBEDDING_MODEL: 'gemini-embedding-001',
        EMBEDDING_DIMENSION: '2',
      }),
    ).embed(['texte']);
    expect(requests[0].url).toBe(`${GEMINI}/embeddings`);
    expect(requests[0].headers.Authorization).toBe('Bearer cle-de-test');
  });
});
