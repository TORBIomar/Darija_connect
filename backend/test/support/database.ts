import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { vector } from '@electric-sql/pglite-pgvector';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';

const MIGRATIONS = join(__dirname, '..', '..', 'prisma', 'migrations');

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      probe.close(() => resolve(port));
    });
  });
}

/** PostgreSQL embarque avec pgvector, initialise par les vraies migrations. */
export async function startDatabase() {
  const db = await PGlite.create({ extensions: { vector, pg_trgm } });
  for (const name of readdirSync(MIGRATIONS).sort()) {
    const folder = join(MIGRATIONS, name);
    if (!statSync(folder).isDirectory()) continue;
    await db.exec(readFileSync(join(folder, 'migration.sql'), 'utf8'));
  }

  const port = await freePort();
  const server = new PGLiteSocketServer({ db, port, host: '127.0.0.1' });
  await server.start();

  // PGlite partage une seule session entre ses clients : pgbouncer=true evite
  // les collisions de requetes preparees nommees entre deux PrismaClient.
  return {
    url: `postgresql://postgres:postgres@127.0.0.1:${port}/postgres?schema=public&sslmode=disable&connection_limit=1&pgbouncer=true`,
    async stop() {
      await server.stop();
      await db.close();
    },
  };
}
