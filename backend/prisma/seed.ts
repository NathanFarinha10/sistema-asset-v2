import { randomBytes } from 'node:crypto';

import { env } from '../src/shared/config/env';
import { prisma } from '../src/shared/database/prisma';
import { hashPassword } from '../src/shared/utils/password';

const statuses = ['ACTIVE', 'INACTIVE', 'BLOCKED'];

// Papéis iniciais. A matriz papel × capacidade de verdade entra pelo protocolo de
// migração (módulo `management/access`).
const permissions = ['Administrador', 'Gestão', 'Mesa', 'Risco e compliance', 'Backoffice'];

/**
 * Só no modo sem login (`AUTH_DISABLED=true`, proibido em produção): garante que o usuário
 * fixo de desenvolvimento exista no banco, porque puxar um item da fila e assinar um evento
 * gravam o autor. A senha é aleatória e descartada: ninguém entra com ele.
 */
async function ensureDevUser(): Promise<void> {
  const active = await prisma.status.findUniqueOrThrow({ where: { name: 'ACTIVE' } });
  const admin = await prisma.permission.findUniqueOrThrow({ where: { name: 'Administrador' } });
  await prisma.user.upsert({
    where: { id: env.devUserId },
    update: {},
    create: {
      id: env.devUserId,
      name: 'Desenvolvimento',
      email: env.devUserEmail,
      password: await hashPassword(randomBytes(32).toString('hex')),
      statusId: active.id,
      scopeAll: true,
      permissions: { create: { permissionId: admin.id } },
    },
  });
  console.log(`Usuário de desenvolvimento garantido (${env.devUserEmail}).`);
}

async function main() {
  for (const name of statuses) {
    await prisma.status.upsert({ where: { name }, update: {}, create: { name } });
  }

  for (const name of permissions) {
    await prisma.permission.upsert({ where: { name }, update: {}, create: { name } });
  }

  if (env.authDisabled) await ensureDevUser();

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
