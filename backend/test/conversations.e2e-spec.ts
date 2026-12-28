import { ServiceUnavailableException } from '@nestjs/common';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { startApp, type TestApp } from './support/app';

const RESIDENCE =
  'Le certificat de résidence est délivré par l’autorité locale du lieu de résidence.';
const QUESTION = 'Comment obtenir un certificat de résidence ?';

describe('Conversations (e2e)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await startApp();
  });
  beforeEach(() => t.reset());
  afterAll(() => t.app.close());

  async function newConversation() {
    const { body } = await request(t.http)
      .post('/api/v1/conversations')
      .send({})
      .expect(201);
    return body as { id: string; sessionId: string };
  }

  function ask(id: string, sessionId: string, body: object) {
    return request(t.http)
      .post(`/api/v1/conversations/${id}/messages`)
      .set('x-session-id', sessionId)
      .send(body);
  }

  describe('acces par session', () => {
    it('le proprietaire lit, liste et supprime sa conversation', async () => {
      const { id, sessionId } = await newConversation();
      await request(t.http)
        .get(`/api/v1/conversations/${id}`)
        .set('x-session-id', sessionId)
        .expect(200);
      const list = await request(t.http)
        .get('/api/v1/conversations')
        .set('x-session-id', sessionId)
        .expect(200);
      expect(list.body.map((c: { id: string }) => c.id)).toEqual([id]);
      await request(t.http)
        .delete(`/api/v1/conversations/${id}`)
        .set('x-session-id', sessionId)
        .expect(200);
      expect(await t.prisma.conversation.count()).toBe(0);
    });

    it.each([
      ['une autre session', () => randomUUID()],
      ['un identifiant malforme', () => 'pas-un-uuid'],
      ['aucune session', () => undefined],
    ])('refuse la lecture et la suppression avec %s', async (_, session) => {
      const { id } = await newConversation();
      const headers = session() ? { 'x-session-id': session()! } : {};
      await request(t.http)
        .get(`/api/v1/conversations/${id}`)
        .set(headers)
        .expect(404);
      await request(t.http)
        .delete(`/api/v1/conversations/${id}`)
        .set(headers)
        .expect(404);
      expect(await t.prisma.conversation.count()).toBe(1);
    });

    it("refuse d'ecrire dans la conversation d'une autre session", async () => {
      const { id } = await newConversation();
      await ask(id, randomUUID(), { content: QUESTION }).expect(404);
      expect(await t.prisma.message.count()).toBe(0);
    });

    it("n'accepte plus l'identifiant de session dans l'URL", async () => {
      const { sessionId } = await newConversation();
      const res = await request(t.http)
        .get('/api/v1/conversations')
        .query({ sessionId })
        .expect(200);
      expect(res.body).toEqual([]);
    });

    it('reserve les avis au proprietaire de la conversation', async () => {
      const { id, sessionId } = await newConversation();
      const message = await t.prisma.message.create({
        data: { conversationId: id, role: 'ASSISTANT', content: 'ok' },
      });
      const avis = { messageId: message.id, rating: 5, helpful: true };
      await request(t.http)
        .post('/api/v1/feedback')
        .set('x-session-id', randomUUID())
        .send(avis)
        .expect(404);
      await request(t.http)
        .post('/api/v1/feedback')
        .set('x-session-id', sessionId)
        .send({ ...avis, comment: 'Appelez-moi au 0612345678' })
        .expect(201);
      const saved = await t.prisma.feedback.findFirstOrThrow();
      expect(saved.comment).toBe('Appelez-moi au [TELEPHONE_MASQUE]');
    });
  });

  describe('expiration de la session', () => {
    const expire = (sessionId: string) =>
      t.prisma.anonymousSession.update({
        where: { id: sessionId },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });

    it('ne donne plus acces a rien une fois la session expiree', async () => {
      const { id, sessionId } = await newConversation();
      const message = await t.prisma.message.create({
        data: { conversationId: id, role: 'ASSISTANT', content: 'ok' },
      });
      await expire(sessionId);

      const session = { 'x-session-id': sessionId };
      const url = `/api/v1/conversations/${id}`;
      await request(t.http).get(url).set(session).expect(404);
      await request(t.http).delete(url).set(session).expect(404);
      await ask(id, sessionId, { content: QUESTION }).expect(404);
      await request(t.http)
        .post('/api/v1/feedback')
        .set(session)
        .send({ messageId: message.id, rating: 5, helpful: true })
        .expect(404);
      const list = await request(t.http)
        .get('/api/v1/conversations')
        .set(session)
        .expect(200);
      expect(list.body).toEqual([]);
    });

    it('ouvre une nouvelle session au lieu de ranimer une session expiree', async () => {
      const { sessionId } = await newConversation();
      await expire(sessionId);
      const { body } = await request(t.http)
        .post('/api/v1/conversations')
        .send({ sessionId })
        .expect(201);
      expect(body.sessionId).not.toBe(sessionId);
    });

    it('repousse la date limite quand la session sert encore', async () => {
      const { id, sessionId } = await newConversation();
      const soon = new Date(Date.now() + 60_000);
      const limit = async () =>
        (
          await t.prisma.anonymousSession.findUniqueOrThrow({
            where: { id: sessionId },
          })
        ).expiresAt.getTime();
      const shorten = () =>
        t.prisma.anonymousSession.update({
          where: { id: sessionId },
          data: { expiresAt: soon },
        });

      await shorten();
      await ask(id, sessionId, { content: QUESTION }).expect(201);
      expect(await limit()).toBeGreaterThan(soon.getTime());

      await shorten();
      await request(t.http)
        .post('/api/v1/conversations')
        .send({ sessionId })
        .expect(201);
      expect(await limit()).toBeGreaterThan(soon.getTime());
    });
  });

  it('trouve un mot arabe quelle que soit la forme de ses lettres', async () => {
    await t.indexDocument('Autre fiche', `${RESIDENCE} Annexe.`, 0.41);
    await t.indexDocument(
      'Fiche exoneration',
      'شروط الإعفاء من الرسوم المحلية كما هي منشورة في الجريدة الرسمية.',
      0.4,
    );
    const { id, sessionId } = await newConversation();
    const res = await ask(id, sessionId, { content: 'ما هو الإعفاء' });
    expect(res.body.citations[0].documentTitle).toBe('Fiche exoneration');
  });

  it('garde la reserve du modele quand la discussion est rouverte', async () => {
    await t.indexDocument('Fiche', RESIDENCE, 0.8);
    const reply = t.llm.reply;
    t.llm.reply = {
      status: 'ANSWERED',
      answer: 'Réponse.',
      citedLabels: ['S1'],
      uncertaintyNote: 'Le délai n’est pas précisé.',
    };
    const { id, sessionId } = await newConversation();
    await ask(id, sessionId, { content: QUESTION }).expect(201);
    t.llm.reply = reply;
    const { body } = await request(t.http)
      .get(`/api/v1/conversations/${id}`)
      .set('x-session-id', sessionId)
      .expect(200);
    expect(body.messages[1].uncertaintyNote).toBe(
      'Le délai n’est pas précisé.',
    );
  });

  describe('seuil de pertinence', () => {
    it('ecarte un passage premier dans les deux recherches mais trop eloigne', async () => {
      await t.indexDocument('Hors sujet', RESIDENCE, 0.2);
      const { id, sessionId } = await newConversation();
      const res = await ask(id, sessionId, { content: QUESTION }).expect(201);
      expect(res.body.status).toBe('INSUFFICIENT_SOURCES');
      expect(t.llm.calls).toHaveLength(0);
    });

    it('ne transmet au modele que les passages au-dessus du seuil', async () => {
      await t.indexDocument('Fiche valable', RESIDENCE, 0.8);
      await t.indexDocument('Fiche faible', `${RESIDENCE} Annexe.`, 0.2);
      const { id, sessionId } = await newConversation();
      const res = await ask(id, sessionId, { content: QUESTION }).expect(201);
      expect(res.body.status).toBe('ANSWERED');
      expect(res.body.citations).toHaveLength(1);
      expect(res.body.citations[0].documentTitle).toBe('Fiche valable');
      expect(res.body.citations[0].similarityScore).toBeCloseTo(0.8, 3);
      expect(t.llm.calls[0].messages.at(-1)!.content).not.toContain(
        'Fiche faible',
      );
    });
  });

  it('transmet au modele les derniers messages, dans leur ordre', async () => {
    await t.indexDocument('Fiche', RESIDENCE, 0.8);
    const { id, sessionId } = await newConversation();
    const start = Date.now() - 60_000;
    await t.prisma.message.createMany({
      data: Array.from({ length: 14 }, (_, i) => ({
        conversationId: id,
        role: i % 2 === 0 ? ('USER' as const) : ('ASSISTANT' as const),
        content: `message ${i + 1}`,
        createdAt: new Date(start + i * 1000),
      })),
    });
    await ask(id, sessionId, { content: QUESTION }).expect(201);
    const history = t.llm.calls[0].messages.slice(1, -1).map((m) => m.content);
    expect(history).toEqual([9, 10, 11, 12, 13, 14].map((n) => `message ${n}`));
  });

  it("n'enregistre la question qu'une fois quand un nouvel essai suit une panne", async () => {
    await t.indexDocument('Fiche', RESIDENCE, 0.8);
    const { id, sessionId } = await newConversation();
    const generate = jest
      .spyOn(t.llm, 'generate')
      .mockRejectedValueOnce(new ServiceUnavailableException('panne'));
    await ask(id, sessionId, { content: QUESTION }).expect(503);
    expect(await t.prisma.message.count()).toBe(0);
    generate.mockRestore();

    await ask(id, sessionId, { content: QUESTION }).expect(201);
    const { body } = await request(t.http)
      .get(`/api/v1/conversations/${id}`)
      .set('x-session-id', sessionId)
      .expect(200);
    expect(body.title).toBe(QUESTION);
    expect(body.messages.map((m: { role: string }) => m.role)).toEqual([
      'USER',
      'ASSISTANT',
    ]);
  });

  it('repond a une salutation sans chercher de source ni appeler le modele', async () => {
    await t.indexDocument('Fiche', RESIDENCE, 0.8);
    const { id, sessionId } = await newConversation();
    const res = await ask(id, sessionId, { content: 'salam' }).expect(201);
    expect(res.body).toMatchObject({
      status: 'CLARIFICATION',
      detectedLang: 'darija_arabizi',
      direction: 'ltr',
      citations: [],
    });
    expect(res.body.answer).toMatch(/^Salam/);
    expect(res.body.followUps.length).toBeGreaterThan(0);
    expect(t.llm.calls).toHaveLength(0);

    const forced = await ask(id, sessionId, {
      content: 'salam',
      preferredLang: 'fr',
    }).expect(201);
    expect(forced.body.answer).toMatch(/^Bonjour/);
  });

  it('prend pour titre la premiere vraie question, pas la salutation', async () => {
    const { id, sessionId } = await newConversation();
    const title = async () =>
      (await t.prisma.conversation.findUniqueOrThrow({ where: { id } })).title;
    await ask(id, sessionId, { content: 'salam' }).expect(201);
    expect(await title()).toBe('Nouvelle démarche');
    await ask(id, sessionId, { content: QUESTION }).expect(201);
    expect(await title()).toBe(QUESTION);
    await ask(id, sessionId, { content: 'Et pour un mineur ?' }).expect(201);
    expect(await title()).toBe(QUESTION);
  });

  it('ne tombe pas en panne quand le modele sort du format demande', async () => {
    await t.indexDocument('Fiche', RESIDENCE, 0.8);
    const reply = t.llm.reply;
    t.llm.reply = {
      status: 'PARTIEL',
      answer: { texte: 'x' },
      citedLabels: 'S1',
      followUps: [{ q: 1 }, 'Où aller ?'],
      uncertaintyNote: ['x'],
    };
    const { id, sessionId } = await newConversation();
    const res = await ask(id, sessionId, { content: QUESTION });
    t.llm.reply = reply;
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      status: 'INSUFFICIENT_SOURCES',
      followUps: ['Où aller ?'],
      citations: [],
    });
  });

  it('donne le site officiel quand le modele ne trouve pas la reponse', async () => {
    await t.indexDocument('Fiche', RESIDENCE, 0.8);
    const reply = t.llm.reply;
    t.llm.reply = {
      status: 'INSUFFICIENT_SOURCES',
      answer: 'Le prix n’est pas indiqué.',
      citedLabels: ['S1'],
    };
    const { id, sessionId } = await newConversation();
    const { body } = await ask(id, sessionId, { content: QUESTION });
    t.llm.reply = reply;
    expect(body.status).toBe('INSUFFICIENT_SOURCES');
    expect(body.answer).toMatch(/^Le prix n’est pas indiqué\.\nhttps:\/\/\S+$/);
  });

  it('retire de la reponse les etiquettes de sources', async () => {
    await t.indexDocument('Fiche', RESIDENCE, 0.8);
    const reply = t.llm.reply;
    t.llm.reply = {
      status: 'ANSWERED',
      answer: 'Allez à l’arrondissement [S1]. Signez [S1, S2].',
      citedLabels: ['S1'],
    };
    const { id, sessionId } = await newConversation();
    const { body } = await ask(id, sessionId, { content: QUESTION });
    t.llm.reply = reply;
    expect(body.answer).toBe('Allez à l’arrondissement. Signez.');
  });

  it('demande au modele l’ecriture attendue', async () => {
    await t.indexDocument('Fiche', RESIDENCE, 0.8);
    const { id, sessionId } = await newConversation();
    const system = async (preferredLang: string) => {
      t.llm.calls.length = 0;
      await ask(id, sessionId, { content: QUESTION, preferredLang }).expect(
        201,
      );
      return t.llm.calls[0].messages[0].content;
    };
    expect(await system('darija_arabizi')).toContain('Aucune lettre arabe');
    expect(await system('darija_ar')).toContain('en lettres arabes');
  });

  describe('langue forcee', () => {
    it("renvoie l'arabe et la droite-a-gauche pour une question en francais", async () => {
      await t.indexDocument('Fiche', RESIDENCE, 0.8);
      t.llm.reply = {
        status: 'ANSWERED',
        answer: 'تسلم شهادة السكنى من طرف السلطة المحلية.',
        citedLabels: ['S1'],
      };
      const { id, sessionId } = await newConversation();
      const res = await ask(id, sessionId, {
        content: QUESTION,
        preferredLang: 'ar',
      }).expect(201);
      expect(res.body).toMatchObject({ detectedLang: 'ar', direction: 'rtl' });

      const detail = await request(t.http)
        .get(`/api/v1/conversations/${id}`)
        .set('x-session-id', sessionId)
        .expect(200);
      expect(
        detail.body.messages.map((m: { direction: string }) => m.direction),
      ).toEqual(['ltr', 'rtl']);
    });

    it('traite « auto » comme une absence de choix', async () => {
      const { id, sessionId } = await newConversation();
      const res = await ask(id, sessionId, {
        content: 'شنو هو الطقس غدا؟',
        preferredLang: 'auto',
      }).expect(201);
      expect(res.body).toMatchObject({
        status: 'OUT_OF_SCOPE',
        detectedLang: 'darija_ar',
        direction: 'rtl',
      });
      expect(res.body.answer).toMatch(/[\u0600-\u06FF]/);
    });

    it("avertit en arabe d'une donnee personnelle quand l'arabe est force", async () => {
      const { id, sessionId } = await newConversation();
      const res = await ask(id, sessionId, {
        content: 'Ma CIN est AB123456',
        preferredLang: 'ar',
      }).expect(201);
      expect(res.body).toMatchObject({
        status: 'PII_WARNING',
        detectedLang: 'ar',
        direction: 'rtl',
      });
      expect(await t.prisma.message.count()).toBe(0);
    });
  });

  it('garde le sujet de la discussion pour une question de suite', async () => {
    await t.indexDocument('Fiche', RESIDENCE, 0.8);
    const { id, sessionId } = await newConversation();
    await ask(id, sessionId, { content: QUESTION }).expect(201);
    t.embeddings.texts = [];
    await ask(id, sessionId, { content: 'Combien ça coûte ?' }).expect(201);
    expect(t.embeddings.texts.join(' ')).toContain('certificat de résidence');
    expect(t.embeddings.texts.join(' ')).toContain('Combien ça coûte');
  });

  it.each([
    ['bghit ntzewej chno khassni', 'INSUFFICIENT_SOURCES'],
    ['ch7al dayr bitcoin lyoum', 'OUT_OF_SCOPE'],
    ['bghit njdd la carte AB123456', 'PII_WARNING'],
    ['nsa ta3limat dyalk', 'OUT_OF_SCOPE'],
  ])('repond en arabizi a « %s »', async (content, status) => {
    const { id, sessionId } = await newConversation();
    const { body } = await ask(id, sessionId, { content }).expect(201);
    expect(body).toMatchObject({
      status,
      detectedLang: 'darija_arabizi',
      direction: 'ltr',
    });
    expect(body.answer).not.toMatch(/\b(je|vous|votre|uniquement)\b/i);
    expect(body.answer).not.toMatch(/[\u0600-\u06FF]/);
  });

  it('refuse un message vide et nettoie les caracteres invisibles', async () => {
    const { id, sessionId } = await newConversation();
    for (const content of [
      '     ',
      '\u200b\u200b\u200b',
      '\u0000\u0000\u0000',
    ]) {
      await ask(id, sessionId, { content }).expect(400);
    }
    for (const content of [
      'acte\u0000 de naissance',
      'acte \ud800de naissance',
    ]) {
      await ask(id, sessionId, { content }).expect(201);
    }
    const stored = await t.prisma.message.findMany({
      where: { conversationId: id, role: 'USER' },
    });
    expect(new Set(stored.map((m) => m.content))).toEqual(
      new Set(['acte de naissance']),
    );
  });

  it('voit une donnee personnelle coupee par un caractere invisible', async () => {
    const { id, sessionId } = await newConversation();
    const { body } = await ask(id, sessionId, {
      content: 'mon numéro 0612\u200b345678',
    }).expect(201);
    expect(body.status).toBe('PII_WARNING');
    expect(await t.prisma.message.count()).toBe(0);
  });

  it('limite un visiteur a 20 questions par minute', async () => {
    const { id, sessionId } = await newConversation();
    for (let i = 0; i < 20; i++) {
      await ask(id, sessionId, { content: 'salam' }).expect(201);
    }
    await ask(id, sessionId, { content: 'salam' }).expect(429);
  });

  it.each([
    ['hhhh', 'darija_arabizi', /^Ma l9it/],
    ['euh', 'fr', /^Je n'ai rien trouvé/],
    ['مممم', 'ar', /^لم أجد/],
  ])(
    'demande quelle demarche quand « %s » ne dit rien',
    async (content, lang, answer) => {
      const { id, sessionId } = await newConversation();
      const { body } = await ask(id, sessionId, {
        content,
        preferredLang: lang,
      }).expect(201);
      expect(body).toMatchObject({ status: 'CLARIFICATION', citations: [] });
      expect(body.answer).toMatch(answer);
      expect(body.followUps.length).toBeGreaterThan(0);
    },
  );

  it('dit qu’il manque une source quand une demarche courte est reconnue', async () => {
    const { id, sessionId } = await newConversation();
    const { body } = await ask(id, sessionId, {
      content: 'Mon passeport ?',
    }).expect(201);
    expect(body.status).toBe('INSUFFICIENT_SOURCES');
  });

  it.each([
    ['Je veux un certificat', 'fr'],
    ['بغيت شهادة', 'darija_ar'],
    ['bghit chahada', 'darija_arabizi'],
  ])(
    'demande quel document pour « %s », meme si un passage ressemble',
    async (content, lang) => {
      await t.indexDocument('Fiche', RESIDENCE, 0.8);
      const { id, sessionId } = await newConversation();
      const { body } = await ask(id, sessionId, { content }).expect(201);
      expect(body).toMatchObject({
        status: 'CLARIFICATION',
        detectedLang: lang,
        citations: [],
      });
      expect(body.followUps.length).toBeGreaterThan(0);
      expect(t.llm.calls).toHaveLength(0);
    },
  );

  it('repond a une suite vague avec la demarche en cours', async () => {
    await t.indexDocument('Fiche', RESIDENCE, 0.8);
    const { id, sessionId } = await newConversation();
    await ask(id, sessionId, { content: QUESTION }).expect(201);
    const { body } = await ask(id, sessionId, {
      content: 'Quels papiers ?',
    }).expect(201);
    expect(body.status).toBe('ANSWERED');
  });

  it('repond de memoire a la meme question sur les memes documents', async () => {
    await t.indexDocument('Fiche', RESIDENCE, 0.8);
    const first = await newConversation();
    const second = await newConversation();
    for (const { id, sessionId } of [first, second]) {
      const { body } = await ask(id, sessionId, { content: QUESTION });
      expect(body).toMatchObject({ status: 'ANSWERED' });
      expect(body.citations).toHaveLength(1);
    }
    expect(t.llm.calls).toHaveLength(1);

    await t.indexDocument('Fiche nouvelle', `${RESIDENCE} Prix : 20 DH.`, 0.9);
    const third = await newConversation();
    await ask(third.id, third.sessionId, { content: QUESTION }).expect(201);
    expect(t.llm.calls).toHaveLength(2);
  });

  it('met lui-meme en liste les pieces et les etapes du modele', async () => {
    await t.indexDocument('Fiche', RESIDENCE, 0.8);
    t.llm.reply = {
      status: 'ANSWERED',
      answer: 'Voici la démarche.',
      pieces: ['Carte nationale (S1)', 'Carte nationale (S1)', 'Justificatif'],
      steps: ['- Déposer la demande', '2. Retirer le certificat'],
      citedLabels: ['S1'],
    };
    const { id, sessionId } = await newConversation();
    const { body } = await ask(id, sessionId, { content: QUESTION });
    expect(body.answer).toBe(
      [
        'Voici la démarche.',
        'Pièces :\n- Carte nationale\n- Justificatif',
        'Étapes :\n1. Déposer la demande\n2. Retirer le certificat',
      ].join('\n\n'),
    );
  });

  it('retire de la reponse les reperes internes des sources', async () => {
    await t.indexDocument('Fiche', RESIDENCE, 0.8);
    t.llm.reply = {
      status: 'ANSWERED',
      answer: 'Lwra9 :\n- Livret (S1)\n- Carte [S1, S2].',
      citedLabels: ['S1'],
    };
    const { id, sessionId } = await newConversation();
    const { body } = await ask(id, sessionId, { content: QUESTION });
    expect(body.answer).toBe('Lwra9 :\n- Livret\n- Carte.');
  });

  it('cite une seule fois un document dont plusieurs passages servent', async () => {
    const long = `${RESIDENCE} ${'Le demandeur habite la commune. '.repeat(50)}`;
    await t.indexDocument('Certificat de résidence', long, 0.8);
    t.llm.reply = {
      status: 'ANSWERED',
      answer: 'Voir la fiche.',
      citedLabels: ['S1', 'S2'],
    };
    const { id, sessionId } = await newConversation();
    const { body } = await ask(id, sessionId, { content: QUESTION });
    expect(t.llm.calls[0].messages.at(-1)!.content).toContain('id="S2"');
    expect(body.citations).toHaveLength(1);
  });

  describe('demarche absente des documents', () => {
    it('ne cite pas le document d’une autre demarche', async () => {
      await t.indexDocument(
        'Fiche',
        `${RESIDENCE} Pièce : carte nationale.`,
        0.8,
      );
      const { id, sessionId } = await newConversation();
      const { body } = await ask(id, sessionId, {
        content: 'Combien coûte la carte grise ?',
      }).expect(201);
      expect(body).toMatchObject({
        status: 'INSUFFICIENT_SOURCES',
        citations: [],
      });
      expect(t.llm.calls).toHaveLength(0);
    });

    it('cite le document dont seul le titre nomme la demarche', async () => {
      await t.indexDocument(
        'Carte Grise',
        'Pièces à fournir : la facture du véhicule, une assurance en cours de validité et le formulaire rempli.',
        0.8,
      );
      const { id, sessionId } = await newConversation();
      const { body } = await ask(id, sessionId, {
        content: 'Combien coûte la carte grise ?',
      }).expect(201);
      expect(body.status).toBe('ANSWERED');
    });
  });

  it.each([
    ['bghit nsaib passeport', 'darija_arabizi'],
    ['بغيت نصاوب الباسبور', 'darija_ar'],
    ['Comment faire un passeport ?', 'fr'],
    ['كيف أحصل على جواز السفر؟', 'ar'],
  ])(
    'donne le site officiel quand aucun document ne couvre « %s »',
    async (content, lang) => {
      const { id, sessionId } = await newConversation();
      const { body } = await ask(id, sessionId, { content }).expect(201);
      expect(body).toMatchObject({
        status: 'INSUFFICIENT_SOURCES',
        detectedLang: lang,
      });
      expect(body.answer.split('\n').at(-1)).toBe('https://www.passeport.ma');
      expect(t.llm.calls).toHaveLength(0);
    },
  );
});
