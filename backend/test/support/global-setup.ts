import { startDatabase } from './database';

export default async function globalSetup(): Promise<void> {
  const database = await startDatabase();
  process.env.DATABASE_URL = database.url;
  (globalThis as { __DATABASE__?: typeof database }).__DATABASE__ = database;
}
