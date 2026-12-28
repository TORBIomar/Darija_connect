import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ThrottlerStorage, ThrottlerStorageService } from '@nestjs/throttler';
import { randomUUID } from 'node:crypto';
import type { App } from 'supertest/types';
import { AppModule } from '../../src/app.module';
import { configureHttp } from '../../src/app.setup';
import {
  EMBEDDING_PROVIDER,
  LLM_PROVIDER,
  type LlmGenerateOptions,
} from '../../src/modules/ai-orchestration/ai-providers.interface';
import { AnswerCache } from '../../src/modules/ai-orchestration/answer-cache';
import { DocumentsIngestionService } from '../../src/modules/documents/documents-ingestion.service';
import { PrismaService } from '../../src/prisma/prisma.service';

const DIMENSIONS = 1536;

/** Vecteur unitaire dont le cosinus avec l'axe 0 vaut exactement `cosine`. */
export function vectorAt(cosine: number): number[] {
  const vector = Array.from({ length: DIMENSIONS }, () => 0);
  vector[0] = cosine;
  vector[1] = Math.sqrt(1 - cosine * cosine);
  return vector;
}

const DEFAULT_REPLY = {
  status: 'ANSWERED',
  answer: 'Reponse de test.',
  citedLabels: ['S1'],
};

/** Remplace le modele de langage : renvoie `reply` et garde les appels recus. */
export class FakeLlm {
  readonly name = 'fake-llm';
  calls: LlmGenerateOptions[] = [];
  reply: unknown = DEFAULT_REPLY;

  generate(options: LlmGenerateOptions): Promise<string> {
    this.calls.push(options);
    return Promise.resolve(
      typeof this.reply === 'string' ? this.reply : JSON.stringify(this.reply),
    );
  }
}

/** Les questions tombent sur l'axe 0 ; un document fixe son cosinus via [cos=x]. */
class FakeEmbeddings {
  readonly name = 'fake-embeddings';
  readonly dimensions = DIMENSIONS;
  texts: string[] = [];

  embed(texts: string[]): Promise<number[][]> {
    this.texts.push(...texts);
    return Promise.resolve(
      texts.map((text) => {
        const match = /\[cos=([\d.]+)\]/.exec(text);
        return vectorAt(match ? Number(match[1]) : 1);
      }),
    );
  }
}

export async function startApp() {
  const llm = new FakeLlm();
  const embeddings = new FakeEmbeddings();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(LLM_PROVIDER)
    .useValue(llm)
    .overrideProvider(EMBEDDING_PROVIDER)
    .useValue(embeddings)
    .compile();

  const app: INestApplication<App> = moduleRef.createNestApplication();
  configureHttp(app);
  await app.init();

  const prisma = app.get(PrismaService);
  const ingestion = app.get(DocumentsIngestionService);
  const cache = app.get(AnswerCache);
  const throttler = app.get<ThrottlerStorageService>(ThrottlerStorage);

  return {
    app,
    llm,
    embeddings,
    prisma,
    http: app.getHttpServer(),
    async reset() {
      await prisma.anonymousSession.deleteMany();
      await prisma.officialSource.deleteMany();
      // Chaque test est un nouveau visiteur pour la limite de requetes.
      throttler.onApplicationShutdown();
      cache.clear();
      llm.calls = [];
      llm.reply = DEFAULT_REPLY;
      embeddings.texts = [];
    },
    async indexDocument(title: string, content: string, cosine: number) {
      const source = await prisma.officialSource.create({
        data: {
          name: title,
          organization: 'Commune de test',
          officialUrl: `https://exemple.test/${randomUUID()}`,
          domain: 'orientation',
          verified: true,
        },
      });
      await ingestion.ingestBuffer({
        sourceId: source.id,
        title,
        language: 'fr',
        mimeType: 'text/plain',
        buffer: Buffer.from(`${content} [cos=${cosine}]`, 'utf8'),
      });
    },
  };
}

export type TestApp = Awaited<ReturnType<typeof startApp>>;
