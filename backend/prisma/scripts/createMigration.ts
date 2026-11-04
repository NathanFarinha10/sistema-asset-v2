/**
 * Gera uma nova migration comparando o schema do Prisma diretamente com o
 * banco de dados real (datasource do prisma.config.ts), SEM usar shadow database.
 *
 * Uso:
 *   npm run prisma:migrate:create -- nome_da_migration
 *
 * Depois de revisar o SQL gerado, aplique com:
 *   npm run prisma:migrate:deploy
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const rawName = process.argv[2];

if (!rawName) {
  console.error('Erro: informe o nome da migration. Ex: npm run prisma:migrate:create -- add_user');
  process.exit(1);
}

const name = rawName
  .trim()
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '_')
  .replace(/^_+|_+$/g, '');

const timestamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);

const migrationDir = join('prisma', 'migrations', `${timestamp}_${name}`);
const migrationFile = join(migrationDir, 'migration.sql');

const sql = execFileSync(
  'npx',
  [
    'prisma',
    'migrate',
    'diff',
    '--from-config-datasource',
    'prisma.config.ts',
    '--to-schema',
    'prisma/schema.prisma',
    '--script',
  ],
  { encoding: 'utf8', shell: true },
).trim();

if (sql.length === 0 || sql.includes('This is an empty migration.')) {
  console.log('Nenhuma diferença entre o schema e o banco. Nada a fazer.');
  process.exit(0);
}

mkdirSync(migrationDir, { recursive: true });

try {
  writeFileSync(migrationFile, `${sql}\n`);
} catch (error) {
  rmSync(migrationDir, { recursive: true, force: true });
  throw error;
}

console.log(`Migration criada em ${migrationFile}`);
console.log('Revise o SQL e aplique com: npm run prisma:migrate:deploy');
