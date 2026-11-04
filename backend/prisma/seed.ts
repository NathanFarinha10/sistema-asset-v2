import { prisma } from '../src/shared/database/prisma';

const statuses = ['ACTIVE', 'INACTIVE', 'BLOCKED'];

// Papéis iniciais. A matriz papel × capacidade de verdade entra pelo protocolo de
// migração (módulo `management/access`).
const permissions = ['Administrador', 'Gestão', 'Mesa', 'Risco e compliance', 'Backoffice'];

async function main() {
  for (const name of statuses) {
    await prisma.status.upsert({ where: { name }, update: {}, create: { name } });
  }

  for (const name of permissions) {
    await prisma.permission.upsert({ where: { name }, update: {}, create: { name } });
  }

  console.log(
    `Seed concluído: ${statuses.length} status e ${permissions.length} permissões garantidos.`,
  );
}

main()
  .catch((error) => {
    console.error('Falha ao executar o seed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
