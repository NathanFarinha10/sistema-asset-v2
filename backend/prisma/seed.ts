import { randomBytes } from 'node:crypto';

import { env } from '../src/shared/config/env';
import { prisma } from '../src/shared/database/prisma';
import { ROLE_RENAMES, ROLES } from '../src/shared/domain/roles';
import { hashPassword } from '../src/shared/utils/password';

const statuses = ['ACTIVE', 'INACTIVE', 'BLOCKED'];

/**
 * Os papéis do ADR 0012. O papel antigo é renomeado (quem o tinha passa a ter o novo); só
 * depois os que faltam são criados. Rodar de novo não muda nada.
 */
async function ensureRoles(): Promise<void> {
  for (const [from, to] of Object.entries(ROLE_RENAMES)) {
    const old = await prisma.permission.findUnique({ where: { name: from } });
    const target = await prisma.permission.findUnique({ where: { name: to } });
    if (old && !target) {
      await prisma.permission.update({ where: { id: old.id }, data: { name: to } });
      console.log(`Papel "${from}" renomeado para "${to}".`);
    }
  }
  for (const role of ROLES) {
    await prisma.permission.upsert({
      where: { name: role.name },
      update: { description: role.description },
      create: { name: role.name, description: role.description },
    });
  }
}

/**
 * Só no modo sem login (`AUTH_DISABLED=true`, proibido em produção): garante que o usuário
 * fixo de desenvolvimento exista no banco, porque puxar um item da fila e assinar um evento
 * gravam o autor. A senha é aleatória e descartada: ninguém entra com ele.
 */
async function ensureDevUser(): Promise<void> {
  const active = await prisma.status.findUniqueOrThrow({ where: { name: 'ACTIVE' } });
  const admin = await prisma.permission.findUniqueOrThrow({ where: { name: 'Administrador' } });
  const developer = await prisma.permission.findUniqueOrThrow({
    where: { name: 'Desenvolvimento' },
  });
  // Dois usuários fixos: o segundo existe para o segundo olho (quem pede não aprova).
  const identities = [
    { id: env.devUserId, name: 'Desenvolvimento', email: env.devUserEmail },
    {
      id: env.devSecondUserId,
      name: 'Desenvolvimento 2 (segundo olho)',
      email: env.devSecondUserEmail,
    },
  ];
  for (const identity of identities) {
    await prisma.user.upsert({
      where: { id: identity.id },
      update: {},
      create: {
        ...identity,
        password: await hashPassword(randomBytes(32).toString('hex')),
        statusId: active.id,
        scopeAll: true,
        permissions: { create: [{ permissionId: admin.id }, { permissionId: developer.id }] },
      },
    });
    // Quem já existia (antes do papel Desenvolvimento) recebe o papel; rodar de novo não muda nada.
    await prisma.userPermission.upsert({
      where: { userId_permissionId: { userId: identity.id, permissionId: developer.id } },
      update: {},
      create: { userId: identity.id, permissionId: developer.id },
    });
    console.log(`Usuário de desenvolvimento garantido (${identity.email}).`);
  }
}
async function main() {
  for (const name of statuses) {
    await prisma.status.upsert({ where: { name }, update: {}, create: { name } });
  }

  await ensureRoles();

  if (env.authDisabled) await ensureDevUser();

  console.log(`Seed concluído: ${statuses.length} status e ${ROLES.length} papéis garantidos.`);
}

main()
  .catch((error) => {
    console.error('Falha ao executar o seed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
