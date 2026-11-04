import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

import { env } from '@shared/config/env';

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

const isLocalDatabase = /@(localhost|127\.0\.0\.1)/.test(env.databaseUrl);

const databaseSchema = (() => {
  try {
    const schema = new URL(env.databaseUrl).searchParams.get('schema');
    return schema && schema.length > 0 ? schema : undefined;
  } catch {
    return undefined;
  }
})();

const adapter = new PrismaPg(
  {
    connectionString: env.databaseUrl,
    ssl: isLocalDatabase ? undefined : { rejectUnauthorized: false },
    // O adapter usa `schema` apenas para qualificar as queries de modelo do
    // Prisma; ele não altera o `search_path` da conexão. Sem isso, queries
    // cruas (`$queryRaw`/`$executeRaw`) com nomes não qualificados procuram a
    // tabela no `search_path` padrão (`public`) e falham quando o schema real
    // vem do `DATABASE_URL` (ex.: `crm`). Definir `search_path` na conexão
    // mantém o schema como fonte única no `DATABASE_URL`.
    ...(databaseSchema ? { options: `-c search_path="${databaseSchema}"` } : {}),
    // Ausente = padrão do driver. Só o banco embutido do HighSDK precisa limitar
    // (ver `DATABASE_POOL_MAX` em `env.ts`).
    ...(env.databasePoolMax !== undefined ? { max: env.databasePoolMax } : {}),
  },
  databaseSchema ? { schema: databaseSchema } : undefined,
);

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    adapter,
    log: ['warn', 'error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}
