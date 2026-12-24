import { startDatabase } from './database';

export default async function globalSetup(): Promise<void> {
  const database = await startDatabase();
  process.env.DATABASE_URL = database.url;
  // Prioritaires sur backend/.env : les reglages locaux ne changent pas les tests.
  process.env.RAG_MIN_SIMILARITY = '0.35';
  process.env.RAG_TOP_K = '8';
  process.env.RAG_RERANK_TOP_N = '5';
  process.env.MAX_UPLOAD_SIZE_MB = '8';
  (globalThis as { __DATABASE__?: typeof database }).__DATABASE__ = database;
}
