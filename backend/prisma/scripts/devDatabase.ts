/**
 * Banco de desenvolvimento do HighSDK.
 *
 * Sobe um PostgreSQL de verdade — o PGlite é o próprio Postgres compilado para
 * WebAssembly — dentro do Node e o publica na porta do `DATABASE_URL`. Mesmo
 * motor, mesmo `provider = "postgresql"` no schema, as mesmas migrations: o que
 * muda é só não precisar instalar Postgres nem subir Docker para abrir o
 * template.
 *
 * Não substitui o banco do ambiente real. É a base descartável do protótipo,
 * onde só entram dados fictícios (ver `prisma/demoSeed.ts`).
 *
 * Uso (deixe rodando em um terminal):
 *   npm run dev:db
 *
 * Os dados ficam em `prisma/.pglite/`; apagar essa pasta zera o banco.
 */
import 'dotenv/config';
import { join } from 'node:path';

import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

const DATA_DIR = join('prisma', '.pglite');

// O `DATABASE_URL` é a fonte única: o banco embutido escuta exatamente onde a
// aplicação vai procurar, sem uma segunda configuração para sair de sincronia.
function readDatabaseUrl(): URL {
  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    throw new Error('[dev:db] Missing required env variable: DATABASE_URL');
  }

  return new URL(databaseUrl);
}

async function main(): Promise<void> {
  const databaseUrl = readDatabaseUrl();
  const host = databaseUrl.hostname || '127.0.0.1';
  const port = Number(databaseUrl.port || '5432');

  const db = await PGlite.create({ dataDir: DATA_DIR });
  const server = new PGLiteSocketServer({
    db,
    host,
    port,
    // O adapter do Prisma abre um pool: com uma conexão só, a aplicação trava.
    maxConnections: 20,
  });

  await server.start();

  console.log(`[dev:db] PostgreSQL embutido escutando em ${host}:${port}`);
  console.log(`[dev:db] Dados em ${DATA_DIR} — apagar a pasta zera o banco.`);
  console.log('[dev:db] Ctrl+C encerra.');

  const shutdown = async (): Promise<void> => {
    await server.stop();
    await db.close();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

main().catch((error: unknown) => {
  console.error('[dev:db] Falha ao subir o banco de desenvolvimento:', error);
  process.exit(1);
});
