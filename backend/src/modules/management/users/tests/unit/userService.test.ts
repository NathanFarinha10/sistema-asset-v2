import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { EmailService } from '@shared/email';
import { comparePassword } from '@shared/utils/password';

import { createUserService } from '../../services/userService';
import type { UserRepository, UserWithRelations } from '../../repositories/userRepository';
import type { Permission, Status, UserArea, UserPermission } from '@prisma/client';

type StatusRecord = Pick<Status, 'id' | 'name'>;

const buildPermission = (id: string, name: string): Permission => ({
  id,
  name,
  description: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  deletedAt: null,
});

const createEmailServiceMock = (): EmailService & {
  sendPasswordResetCodeEmail: ReturnType<typeof vi.fn>;
  sendWelcomeEmail: ReturnType<typeof vi.fn>;
} => ({
  sendPasswordResetCodeEmail: vi.fn(async () => {}),
  sendWelcomeEmail: vi.fn(async () => {}),
});

const createRepositoryMock = (
  initialUsers: UserWithRelations[] = [],
  initialPermissions: Permission[] = [
    buildPermission('perm-admin', 'Administrador'),
    buildPermission('perm-advisor', 'Advisor'),
    buildPermission('perm-planner', 'Planner'),
  ],
) => {
  const users = [...initialUsers];
  const permissions = [...initialPermissions];
  const userPermissions: UserPermission[] = [];
  const userAreas: UserArea[] = [];
  const statuses: StatusRecord[] = [
    { id: 'status-active', name: 'ACTIVE' },
    { id: 'status-inactive', name: 'INACTIVE' },
    { id: 'status-blocked', name: 'BLOCKED' },
  ];

  const repository: UserRepository = {
    async findByEmail(email) {
      return users.find((user) => user.email === email) ?? null;
    },
    async findById(id) {
      return users.find((user) => user.id === id) ?? null;
    },
    async findStatusByName(name) {
      const found = statuses.find((status) => status.name === name);
      return found
        ? ({ ...found, createdAt: new Date(), updatedAt: new Date(), deletedAt: null } as Status)
        : null;
    },
    async findPermissionsByIds(ids) {
      return permissions.filter((permission) => ids.includes(permission.id));
    },
    async findPermissionById(id) {
      return permissions.find((permission) => permission.id === id) ?? null;
    },
    async createWithPermissions(params) {
      const status = statuses.find((item) => item.id === params.statusId);

      const links: (UserPermission & { permission: Permission })[] = params.permissionIds.map(
        (permissionId) => ({
          userId: `user-${users.length + 1}`,
          permissionId,
          assignedAt: new Date(),
          permission: permissions.find((p) => p.id === permissionId)!,
        }),
      );

      const created: UserWithRelations = {
        id: `user-${users.length + 1}`,
        name: params.name,
        email: params.email,
        password: params.password,
        statusId: params.statusId,
        phone: params.phone ?? null,
        lastLoginAt: null,
        scopeAll: false,
        createdAt: new Date(),
        updatedAt: new Date(),
        status: {
          id: status?.id ?? 'status-active',
          name: status?.name ?? 'ACTIVE',
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
        },
        permissions: links,
        areas: [],
        orgMemberships: [],
      };

      users.push(created);
      userPermissions.push(...links);

      return created;
    },
    async findUserPermissionAssignment(userId, permissionId) {
      return (
        userPermissions.find(
          (entry) => entry.userId === userId && entry.permissionId === permissionId,
        ) ?? null
      );
    },
    async assignPermission(userId, permissionId) {
      userPermissions.push({ userId, permissionId, assignedAt: new Date() });
    },
    async removePermission(userId, permissionId) {
      const index = userPermissions.findIndex(
        (entry) => entry.userId === userId && entry.permissionId === permissionId,
      );
      if (index >= 0) {
        userPermissions.splice(index, 1);
      }
    },
    async findUserAreaAssignment(userId, areaSlug) {
      return (
        userAreas.find((entry) => entry.userId === userId && entry.areaSlug === areaSlug) ?? null
      );
    },
    async assignArea(userId, areaSlug) {
      const entry: UserArea = {
        id: `area-${userAreas.length + 1}`,
        userId,
        areaSlug,
        assignedAt: new Date(),
        assignedBy: null,
        leftAt: null,
        leftBy: null,
      };
      userAreas.push(entry);
      const user = users.find((item) => item.id === userId);
      user?.areas.push(entry);
    },
    async removeArea(userId, areaSlug) {
      const index = userAreas.findIndex(
        (entry) => entry.userId === userId && entry.areaSlug === areaSlug,
      );
      if (index >= 0) {
        userAreas.splice(index, 1);
      }
      const user = users.find((item) => item.id === userId);
      if (user) {
        user.areas = user.areas.filter((entry) => entry.areaSlug !== areaSlug);
      }
    },
    async findMany(params) {
      let filtered = [...users];
      if (params.id !== undefined) {
        filtered = filtered.filter((user) => user.id === params.id);
      }
      if (params.name !== undefined) {
        const needle = params.name.toLowerCase();
        filtered = filtered.filter((user) => user.name.toLowerCase().includes(needle));
      }
      if (params.email !== undefined) {
        const needle = params.email.toLowerCase();
        filtered = filtered.filter((user) => user.email.toLowerCase().includes(needle));
      }
      if (params.statusName !== undefined) {
        filtered = filtered.filter((user) => user.status.name === params.statusName);
      }

      const total = filtered.length;
      const items = filtered.slice(params.skip, params.skip + params.take);
      return { items, total };
    },
    async findActiveDirectory() {
      return users
        .filter((user) => user.status.name === 'ACTIVE')
        .sort((first, second) => first.name.localeCompare(second.name))
        .map((user) => ({ id: user.id, name: user.name }));
    },
    async updateUser(id, data) {
      const user = users.find((entry) => entry.id === id);
      if (!user) {
        throw new Error('User not found in mock');
      }
      if (data.name !== undefined) user.name = data.name;
      if (data.email !== undefined) user.email = data.email;
      if (data.phone !== undefined) user.phone = data.phone;
      if (data.scopeAll !== undefined) user.scopeAll = data.scopeAll;
      if (data.statusId !== undefined) {
        const status = statuses.find((entry) => entry.id === data.statusId);
        if (status) {
          user.statusId = status.id;
          user.status = {
            id: status.id,
            name: status.name,
            createdAt: new Date(),
            updatedAt: new Date(),
            deletedAt: null,
          };
        }
      }
      return user;
    },
  };

  return { repository, users, permissions, userPermissions, userAreas };
};

describe('userService', () => {
  let mock: ReturnType<typeof createRepositoryMock>;
  let emailMock: ReturnType<typeof createEmailServiceMock>;

  beforeEach(() => {
    mock = createRepositoryMock();
    emailMock = createEmailServiceMock();
  });

  describe('createUser', () => {
    it('cria usuário ACTIVE, gera senha aleatória, persiste em hash e envia por e-mail', async () => {
      const service = createUserService(mock.repository, emailMock);

      const result = await service.createUser({
        name: '  Maria Silva  ',
        email: 'Maria.Silva@Empresa.com',
        permissionIds: ['perm-advisor', 'perm-planner'],
      });

      expect(result.email).toBe('maria.silva@empresa.com');
      expect(result.name).toBe('Maria Silva');
      expect(result.status).toBe('ACTIVE');
      expect(result.phone).toBeNull();
      expect(result.permissions).toEqual(expect.arrayContaining(['Advisor', 'Planner']));

      const persisted = mock.users[0];
      expect(emailMock.sendWelcomeEmail).toHaveBeenCalledTimes(1);
      const [recipient, plainPassword] = emailMock.sendWelcomeEmail.mock.calls[0];
      expect(recipient).toBe('maria.silva@empresa.com');
      expect(typeof plainPassword).toBe('string');
      expect((plainPassword as string).length).toBeGreaterThanOrEqual(12);
      expect(persisted.password).not.toBe(plainPassword);
      await expect(comparePassword(plainPassword as string, persisted.password)).resolves.toBe(
        true,
      );
    });

    it('persiste o telefone informado quando contém apenas dígitos', async () => {
      const service = createUserService(mock.repository, emailMock);

      const result = await service.createUser({
        name: 'Joana',
        email: 'joana@empresa.com',
        phone: '62991234567',
        permissionIds: ['perm-advisor'],
      });

      expect(result.phone).toBe('62991234567');
      expect(mock.users[0].phone).toBe('62991234567');
    });

    it('rejeita e-mail já cadastrado com 409', async () => {
      const m = createRepositoryMock();
      await m.repository.createWithPermissions({
        name: 'Joana',
        email: 'joana@empresa.com',
        password: 'hash',
        statusId: 'status-active',
        permissionIds: ['perm-advisor'],
      });

      await expect(
        createUserService(m.repository, emailMock).createUser({
          name: 'Outra',
          email: 'joana@empresa.com',
          permissionIds: ['perm-advisor'],
        }),
      ).rejects.toMatchObject({ statusCode: 409, code: 'EMAIL_ALREADY_REGISTERED' });

      expect(emailMock.sendWelcomeEmail).not.toHaveBeenCalled();
    });

    it('rejeita com 500 STATUS_NOT_CONFIGURED quando o status ACTIVE não existe', async () => {
      const m = createRepositoryMock();
      m.repository.findStatusByName = async () => null;

      await expect(
        createUserService(m.repository, emailMock).createUser({
          name: 'Joana',
          email: 'joana@empresa.com',
          permissionIds: ['perm-advisor'],
        }),
      ).rejects.toMatchObject({ statusCode: 500, code: 'STATUS_NOT_CONFIGURED' });

      expect(emailMock.sendWelcomeEmail).not.toHaveBeenCalled();
    });

    it('rejeita com 404 PERMISSION_NOT_FOUND quando algum id é desconhecido', async () => {
      await expect(
        createUserService(mock.repository, emailMock).createUser({
          name: 'Joana',
          email: 'joana@empresa.com',
          permissionIds: ['perm-advisor', 'perm-inexistente'],
        }),
      ).rejects.toMatchObject({ statusCode: 404, code: 'PERMISSION_NOT_FOUND' });

      expect(emailMock.sendWelcomeEmail).not.toHaveBeenCalled();
    });

    it('propaga AppError EMAIL_SEND_FAILED quando o envio do e-mail de boas-vindas falha', async () => {
      emailMock.sendWelcomeEmail.mockRejectedValueOnce(
        Object.assign(new Error('falha'), { statusCode: 502, code: 'EMAIL_SEND_FAILED' }),
      );

      await expect(
        createUserService(mock.repository, emailMock).createUser({
          name: 'Joana',
          email: 'joana@empresa.com',
          permissionIds: ['perm-advisor'],
        }),
      ).rejects.toMatchObject({ statusCode: 502, code: 'EMAIL_SEND_FAILED' });
    });
  });

  describe('assignPermission', () => {
    it('atribui permissão a usuário existente', async () => {
      const m = createRepositoryMock();
      const created = await m.repository.createWithPermissions({
        name: 'Joana',
        email: 'joana@empresa.com',
        password: 'hash',
        statusId: 'status-active',
        permissionIds: ['perm-advisor'],
      });

      await createUserService(m.repository, emailMock).assignPermission(created.id, 'perm-planner');

      expect(
        m.userPermissions.some(
          (entry) => entry.userId === created.id && entry.permissionId === 'perm-planner',
        ),
      ).toBe(true);
    });

    it('rejeita 404 USER_NOT_FOUND', async () => {
      await expect(
        createUserService(mock.repository, emailMock).assignPermission(
          'user-inexistente',
          'perm-advisor',
        ),
      ).rejects.toMatchObject({ statusCode: 404, code: 'USER_NOT_FOUND' });
    });

    it('rejeita 404 PERMISSION_NOT_FOUND', async () => {
      const m = createRepositoryMock();
      const created = await m.repository.createWithPermissions({
        name: 'Joana',
        email: 'joana@empresa.com',
        password: 'hash',
        statusId: 'status-active',
        permissionIds: ['perm-advisor'],
      });

      await expect(
        createUserService(m.repository, emailMock).assignPermission(created.id, 'perm-inexistente'),
      ).rejects.toMatchObject({ statusCode: 404, code: 'PERMISSION_NOT_FOUND' });
    });

    it('rejeita 409 PERMISSION_ALREADY_ASSIGNED', async () => {
      const m = createRepositoryMock();
      const created = await m.repository.createWithPermissions({
        name: 'Joana',
        email: 'joana@empresa.com',
        password: 'hash',
        statusId: 'status-active',
        permissionIds: ['perm-advisor'],
      });

      await expect(
        createUserService(m.repository, emailMock).assignPermission(created.id, 'perm-advisor'),
      ).rejects.toMatchObject({ statusCode: 409, code: 'PERMISSION_ALREADY_ASSIGNED' });
    });
  });

  describe('removePermission', () => {
    it('remove permissão atribuída', async () => {
      const m = createRepositoryMock();
      const created = await m.repository.createWithPermissions({
        name: 'Joana',
        email: 'joana@empresa.com',
        password: 'hash',
        statusId: 'status-active',
        permissionIds: ['perm-advisor'],
      });

      await createUserService(m.repository, emailMock).removePermission(created.id, 'perm-advisor');

      expect(m.userPermissions).toHaveLength(0);
    });

    it('rejeita 404 USER_NOT_FOUND ao remover permissão de usuário inexistente', async () => {
      await expect(
        createUserService(mock.repository, emailMock).removePermission(
          'user-inexistente',
          'perm-advisor',
        ),
      ).rejects.toMatchObject({ statusCode: 404, code: 'USER_NOT_FOUND' });
    });

    it('rejeita 404 PERMISSION_NOT_FOUND ao remover permissão inexistente', async () => {
      const m = createRepositoryMock();
      const created = await m.repository.createWithPermissions({
        name: 'Joana',
        email: 'joana@empresa.com',
        password: 'hash',
        statusId: 'status-active',
        permissionIds: ['perm-advisor'],
      });

      await expect(
        createUserService(m.repository, emailMock).removePermission(created.id, 'perm-inexistente'),
      ).rejects.toMatchObject({ statusCode: 404, code: 'PERMISSION_NOT_FOUND' });
    });

    it('rejeita 404 PERMISSION_NOT_ASSIGNED quando o usuário não tem essa permissão', async () => {
      const m = createRepositoryMock();
      const created = await m.repository.createWithPermissions({
        name: 'Joana',
        email: 'joana@empresa.com',
        password: 'hash',
        statusId: 'status-active',
        permissionIds: ['perm-advisor'],
      });

      await expect(
        createUserService(m.repository, emailMock).removePermission(created.id, 'perm-planner'),
      ).rejects.toMatchObject({ statusCode: 404, code: 'PERMISSION_NOT_ASSIGNED' });
    });
  });

  describe('assignArea', () => {
    const seedUser = (m: ReturnType<typeof createRepositoryMock>) =>
      m.repository.createWithPermissions({
        name: 'Joana',
        email: 'joana@empresa.com',
        password: 'hash',
        statusId: 'status-active',
        permissionIds: ['perm-advisor'],
      });

    it('vincula a área ao usuário', async () => {
      const m = createRepositoryMock();
      const created = await seedUser(m);

      await createUserService(m.repository, emailMock).assignArea(created.id, 'operacoes');

      expect(
        m.userAreas.some((entry) => entry.userId === created.id && entry.areaSlug === 'operacoes'),
      ).toBe(true);
    });

    it('permite mais de uma área para o mesmo usuário', async () => {
      const m = createRepositoryMock();
      const created = await seedUser(m);
      const service = createUserService(m.repository, emailMock);

      await service.assignArea(created.id, 'operacoes');
      await service.assignArea(created.id, 'tecnologia');

      const user = await service.getById(created.id);
      expect(user.areas).toEqual(['operacoes', 'tecnologia']);
    });

    it('rejeita 404 USER_NOT_FOUND', async () => {
      await expect(
        createUserService(mock.repository, emailMock).assignArea('user-inexistente', 'operacoes'),
      ).rejects.toMatchObject({ statusCode: 404, code: 'USER_NOT_FOUND' });
    });

    it('rejeita 409 AREA_ALREADY_ASSIGNED', async () => {
      const m = createRepositoryMock();
      const created = await seedUser(m);
      const service = createUserService(m.repository, emailMock);
      await service.assignArea(created.id, 'operacoes');

      await expect(service.assignArea(created.id, 'operacoes')).rejects.toMatchObject({
        statusCode: 409,
        code: 'AREA_ALREADY_ASSIGNED',
      });
    });
  });

  describe('removeArea', () => {
    const seedUser = (m: ReturnType<typeof createRepositoryMock>) =>
      m.repository.createWithPermissions({
        name: 'Joana',
        email: 'joana@empresa.com',
        password: 'hash',
        statusId: 'status-active',
        permissionIds: ['perm-advisor'],
      });

    it('remove a área vinculada', async () => {
      const m = createRepositoryMock();
      const created = await seedUser(m);
      const service = createUserService(m.repository, emailMock);
      await service.assignArea(created.id, 'operacoes');

      await service.removeArea(created.id, 'operacoes');

      expect(m.userAreas).toHaveLength(0);
    });

    it('rejeita 404 USER_NOT_FOUND', async () => {
      await expect(
        createUserService(mock.repository, emailMock).removeArea('user-inexistente', 'operacoes'),
      ).rejects.toMatchObject({ statusCode: 404, code: 'USER_NOT_FOUND' });
    });

    it('rejeita 404 AREA_NOT_ASSIGNED quando o usuário não tem a área', async () => {
      const m = createRepositoryMock();
      const created = await seedUser(m);

      await expect(
        createUserService(m.repository, emailMock).removeArea(created.id, 'tecnologia'),
      ).rejects.toMatchObject({ statusCode: 404, code: 'AREA_NOT_ASSIGNED' });
    });
  });

  describe('listUsers', () => {
    const seedUsers = async (m: ReturnType<typeof createRepositoryMock>) => {
      await m.repository.createWithPermissions({
        name: 'Ana Souza',
        email: 'ana@empresa.com',
        password: 'hash',
        statusId: 'status-active',
        permissionIds: ['perm-advisor'],
      });
      await m.repository.createWithPermissions({
        name: 'Bruno Lima',
        email: 'bruno@empresa.com',
        password: 'hash',
        statusId: 'status-inactive',
        permissionIds: ['perm-planner'],
      });
      await m.repository.createWithPermissions({
        name: 'Carla Mendes',
        email: 'carla@parceiro.com',
        password: 'hash',
        statusId: 'status-blocked',
        permissionIds: ['perm-advisor'],
      });
    };

    it('lista o diretório somente com usuários ativos em ordem alfabética', async () => {
      const m = createRepositoryMock();
      await seedUsers(m);

      const result = await createUserService(m.repository, emailMock).listActiveDirectory();

      expect(result).toEqual([{ id: m.users[0].id, name: 'Ana Souza' }]);
    });

    it('aplica paginação (skip/take) e retorna total', async () => {
      const m = createRepositoryMock();
      await seedUsers(m);

      const result = await createUserService(m.repository, emailMock).listUsers({
        page: 2,
        pageSize: 2,
      });

      expect(result.total).toBe(3);
      expect(result.page).toBe(2);
      expect(result.pageSize).toBe(2);
      expect(result.totalPages).toBe(2);
      expect(result.items).toHaveLength(1);
    });

    it('filtra por id exato', async () => {
      const m = createRepositoryMock();
      await seedUsers(m);
      const target = m.users[1];

      const result = await createUserService(m.repository, emailMock).listUsers({
        page: 1,
        pageSize: 20,
        id: target.id,
      });

      expect(result.total).toBe(1);
      expect(result.items[0].id).toBe(target.id);
    });

    it('filtra por nome (contém, case-insensitive)', async () => {
      const m = createRepositoryMock();
      await seedUsers(m);

      const result = await createUserService(m.repository, emailMock).listUsers({
        page: 1,
        pageSize: 20,
        name: 'BRUN',
      });

      expect(result.total).toBe(1);
      expect(result.items[0].email).toBe('bruno@empresa.com');
    });

    it('filtra por email (contém, normalizado)', async () => {
      const m = createRepositoryMock();
      await seedUsers(m);

      const result = await createUserService(m.repository, emailMock).listUsers({
        page: 1,
        pageSize: 20,
        email: 'PARCEIRO',
      });

      expect(result.total).toBe(1);
      expect(result.items[0].email).toBe('carla@parceiro.com');
    });

    it('filtra por status', async () => {
      const m = createRepositoryMock();
      await seedUsers(m);

      const result = await createUserService(m.repository, emailMock).listUsers({
        page: 1,
        pageSize: 20,
        statusName: 'BLOCKED',
      });

      expect(result.total).toBe(1);
      expect(result.items[0].status).toBe('BLOCKED');
    });
  });

  describe('updateUser', () => {
    const seedActiveUser = async (m: ReturnType<typeof createRepositoryMock>) =>
      m.repository.createWithPermissions({
        name: 'Joana',
        email: 'joana@empresa.com',
        password: 'hash',
        statusId: 'status-active',
        permissionIds: ['perm-advisor'],
      });

    it('liga e desliga o acesso a todas as gestoras, sem mexer no resto', async () => {
      const m = createRepositoryMock();
      const created = await seedActiveUser(m);
      expect(created.scopeAll).toBe(false);

      const service = createUserService(m.repository, emailMock);
      const on = await service.updateUser(created.id, { scopeAll: true });
      expect(on.scopeAll).toBe(true);
      expect(on.name).toBe('Joana');

      const off = await service.updateUser(created.id, { scopeAll: false });
      expect(off.scopeAll).toBe(false);
    });

    it('devolve as gestoras de que a pessoa é membro, pelo nome vigente da unidade', async () => {
      const m = createRepositoryMock();
      const created = await seedActiveUser(m);
      m.users[0].orgMemberships = [
        { unit: { id: 'unit-1', versions: [{ name: 'Highpar Gestora' }] } },
      ];

      const result = await createUserService(m.repository, emailMock).getById(created.id);

      expect(result.managers).toEqual([{ id: 'unit-1', name: 'Highpar Gestora' }]);
    });

    it('atualiza somente os campos informados', async () => {
      const m = createRepositoryMock();
      const created = await seedActiveUser(m);

      const result = await createUserService(m.repository, emailMock).updateUser(created.id, {
        name: '  Joana Silva  ',
      });

      expect(result.name).toBe('Joana Silva');
      expect(result.email).toBe('joana@empresa.com');
      expect(m.users[0].name).toBe('Joana Silva');
    });

    it('aceita phone null para limpar e mantém valor quando phone é undefined', async () => {
      const m = createRepositoryMock();
      const created = await seedActiveUser(m);
      m.users[0].phone = '62991234567';

      const result1 = await createUserService(m.repository, emailMock).updateUser(created.id, {
        name: 'Joana',
      });
      expect(result1.phone).toBe('62991234567');

      const result2 = await createUserService(m.repository, emailMock).updateUser(created.id, {
        phone: null,
      });
      expect(result2.phone).toBeNull();
    });

    it('troca o status para INACTIVE', async () => {
      const m = createRepositoryMock();
      const created = await seedActiveUser(m);

      const result = await createUserService(m.repository, emailMock).updateUser(created.id, {
        statusName: 'INACTIVE',
      });

      expect(result.status).toBe('INACTIVE');
      expect(m.users[0].status.name).toBe('INACTIVE');
    });

    it('rejeita 404 USER_NOT_FOUND quando id não existe', async () => {
      await expect(
        createUserService(mock.repository, emailMock).updateUser('user-inexistente', {
          name: 'Outra',
        }),
      ).rejects.toMatchObject({ statusCode: 404, code: 'USER_NOT_FOUND' });
    });

    it('rejeita 409 EMAIL_ALREADY_REGISTERED quando email pertence a outro usuário', async () => {
      const m = createRepositoryMock();
      const first = await seedActiveUser(m);
      await m.repository.createWithPermissions({
        name: 'Outro',
        email: 'outro@empresa.com',
        password: 'hash',
        statusId: 'status-active',
        permissionIds: ['perm-advisor'],
      });

      await expect(
        createUserService(m.repository, emailMock).updateUser(first.id, {
          email: 'outro@empresa.com',
        }),
      ).rejects.toMatchObject({ statusCode: 409, code: 'EMAIL_ALREADY_REGISTERED' });
    });

    it('permite manter o próprio email sem disparar conflito', async () => {
      const m = createRepositoryMock();
      const created = await seedActiveUser(m);

      const result = await createUserService(m.repository, emailMock).updateUser(created.id, {
        email: 'Joana@Empresa.com',
        name: 'Joana Atualizada',
      });

      expect(result.email).toBe('joana@empresa.com');
      expect(result.name).toBe('Joana Atualizada');
    });

    it('rejeita 500 STATUS_NOT_CONFIGURED quando o status informado não existe', async () => {
      const m = createRepositoryMock();
      const created = await seedActiveUser(m);
      const originalFindStatusByName = m.repository.findStatusByName;
      m.repository.findStatusByName = async (name) =>
        name === 'INEXISTENTE' ? null : originalFindStatusByName(name);

      await expect(
        createUserService(m.repository, emailMock).updateUser(created.id, {
          statusName: 'INEXISTENTE',
        }),
      ).rejects.toMatchObject({ statusCode: 500, code: 'STATUS_NOT_CONFIGURED' });
    });
  });
});
