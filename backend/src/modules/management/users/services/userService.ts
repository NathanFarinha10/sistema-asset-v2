import { emailService as defaultEmailService, type EmailService } from '@shared/email';
import { AppError } from '@shared/errors';
import { generateRandomPassword, hashPassword } from '@shared/utils/password';

import {
  userRepository as defaultUserRepository,
  type UserRepository,
  type UserWithRelations,
} from '../repositories/userRepository';
import type {
  CreatedUser,
  CreateUserInput,
  ListUsersInput,
  ListUsersResult,
  UpdateUserInput,
} from '../types/user.types';

const ACTIVE_STATUS = 'ACTIVE';

const normalizeEmail = (email: string): string => email.trim().toLowerCase();

const toCreatedUser = (user: UserWithRelations): CreatedUser => ({
  id: user.id,
  name: user.name,
  email: user.email,
  status: user.status.name,
  phone: user.phone,
  lastLoginAt: user.lastLoginAt,
  createdAt: user.createdAt,
  permissions: user.permissions.map((entry) => entry.permission.name),
  areas: user.areas.map((entry) => entry.areaSlug),
  scopeAll: user.scopeAll,
  managers: user.orgMemberships.map((membership) => ({
    id: membership.unit.id,
    name: membership.unit.versions[0]?.name ?? '',
  })),
});

export const createUserService = (
  userRepository: UserRepository = defaultUserRepository,
  emailService: EmailService = defaultEmailService,
) => {
  const createUser = async (input: CreateUserInput): Promise<CreatedUser> => {
    const email = normalizeEmail(input.email);
    const name = input.name.trim();
    const phone = input.phone ?? null;
    const uniquePermissionIds = Array.from(new Set(input.permissionIds));

    const existing = await userRepository.findByEmail(email);

    if (existing) {
      throw new AppError('E-mail já cadastrado', 409, {
        code: 'EMAIL_ALREADY_REGISTERED',
      });
    }

    const permissions = await userRepository.findPermissionsByIds(uniquePermissionIds);

    if (permissions.length !== uniquePermissionIds.length) {
      const foundIds = new Set(permissions.map((permission) => permission.id));
      const missing = uniquePermissionIds.filter((id) => !foundIds.has(id));

      throw new AppError('Permissão não encontrada', 404, {
        code: 'PERMISSION_NOT_FOUND',
        details: { permissoes_ids_invalidos: missing },
      });
    }

    const activeStatus = await userRepository.findStatusByName(ACTIVE_STATUS);

    if (!activeStatus) {
      throw new AppError('Configuração de status indisponível', 500, {
        code: 'STATUS_NOT_CONFIGURED',
      });
    }

    const plainPassword = generateRandomPassword();
    const passwordHash = await hashPassword(plainPassword);

    const user = await userRepository.createWithPermissions({
      name,
      email,
      password: passwordHash,
      statusId: activeStatus.id,
      phone,
      permissionIds: uniquePermissionIds,
    });

    await emailService.sendWelcomeEmail(email, plainPassword);

    return toCreatedUser(user);
  };

  const assignPermission = async (userId: string, permissionId: string): Promise<void> => {
    const user = await userRepository.findById(userId);

    if (!user) {
      throw new AppError('Usuário não encontrado', 404, { code: 'USER_NOT_FOUND' });
    }

    const permission = await userRepository.findPermissionById(permissionId);

    if (!permission) {
      throw new AppError('Permissão não encontrada', 404, { code: 'PERMISSION_NOT_FOUND' });
    }

    const existing = await userRepository.findUserPermissionAssignment(userId, permissionId);

    if (existing) {
      throw new AppError('Permissão já atribuída ao usuário', 409, {
        code: 'PERMISSION_ALREADY_ASSIGNED',
      });
    }

    await userRepository.assignPermission(userId, permissionId);
  };

  const removePermission = async (userId: string, permissionId: string): Promise<void> => {
    const user = await userRepository.findById(userId);

    if (!user) {
      throw new AppError('Usuário não encontrado', 404, { code: 'USER_NOT_FOUND' });
    }

    const permission = await userRepository.findPermissionById(permissionId);

    if (!permission) {
      throw new AppError('Permissão não encontrada', 404, { code: 'PERMISSION_NOT_FOUND' });
    }

    const existing = await userRepository.findUserPermissionAssignment(userId, permissionId);

    if (!existing) {
      throw new AppError('Permissão não atribuída ao usuário', 404, {
        code: 'PERMISSION_NOT_ASSIGNED',
      });
    }

    await userRepository.removePermission(userId, permissionId);
  };

  const findUserOrFail = async (userId: string) => {
    const user = await userRepository.findById(userId);

    if (!user) {
      throw new AppError('Usuário não encontrado', 404, { code: 'USER_NOT_FOUND' });
    }

    return user;
  };

  const assignArea = async (userId: string, areaSlug: string): Promise<void> => {
    await findUserOrFail(userId);

    const existing = await userRepository.findUserAreaAssignment(userId, areaSlug);

    if (existing) {
      throw new AppError('Área já atribuída ao usuário', 409, {
        code: 'AREA_ALREADY_ASSIGNED',
      });
    }

    await userRepository.assignArea(userId, areaSlug);
  };

  const removeArea = async (userId: string, areaSlug: string): Promise<void> => {
    await findUserOrFail(userId);

    const existing = await userRepository.findUserAreaAssignment(userId, areaSlug);

    if (!existing) {
      throw new AppError('Área não atribuída ao usuário', 404, {
        code: 'AREA_NOT_ASSIGNED',
      });
    }

    await userRepository.removeArea(userId, areaSlug);
  };

  const getById = async (userId: string): Promise<CreatedUser> => {
    const user = await userRepository.findById(userId);

    if (!user) {
      throw new AppError('Usuário não encontrado', 404, { code: 'USER_NOT_FOUND' });
    }

    return toCreatedUser(user);
  };

  const listUsers = async (input: ListUsersInput): Promise<ListUsersResult> => {
    const { page, pageSize } = input;
    const skip = (page - 1) * pageSize;
    const normalizedEmail = input.email ? normalizeEmail(input.email) : undefined;
    const normalizedName = input.name ? input.name.trim() : undefined;

    const { items, total } = await userRepository.findMany({
      skip,
      take: pageSize,
      id: input.id,
      name: normalizedName,
      email: normalizedEmail,
      statusName: input.statusName,
    });

    return {
      items: items.map(toCreatedUser),
      total,
      page,
      pageSize,
      totalPages: total === 0 ? 0 : Math.ceil(total / pageSize),
    };
  };

  const listActiveDirectory = () => userRepository.findActiveDirectory();

  const updateUser = async (userId: string, input: UpdateUserInput): Promise<CreatedUser> => {
    const user = await userRepository.findById(userId);

    if (!user) {
      throw new AppError('Usuário não encontrado', 404, { code: 'USER_NOT_FOUND' });
    }

    const data: {
      name?: string;
      email?: string;
      phone?: string | null;
      statusId?: string;
      scopeAll?: boolean;
    } = {};

    if (input.name !== undefined) {
      data.name = input.name.trim();
    }

    if (input.email !== undefined) {
      const newEmail = normalizeEmail(input.email);

      if (newEmail !== user.email) {
        const existing = await userRepository.findByEmail(newEmail);

        if (existing && existing.id !== userId) {
          throw new AppError('E-mail já cadastrado', 409, {
            code: 'EMAIL_ALREADY_REGISTERED',
          });
        }

        data.email = newEmail;
      }
    }

    if (input.phone !== undefined) {
      data.phone = input.phone;
    }

    if (input.scopeAll !== undefined) {
      data.scopeAll = input.scopeAll;
    }

    if (input.statusName !== undefined) {
      const status = await userRepository.findStatusByName(input.statusName);

      if (!status) {
        throw new AppError('Configuração de status indisponível', 500, {
          code: 'STATUS_NOT_CONFIGURED',
        });
      }

      data.statusId = status.id;
    }

    const updated = await userRepository.updateUser(userId, data);

    return toCreatedUser(updated);
  };

  return {
    createUser,
    assignPermission,
    removePermission,
    assignArea,
    removeArea,
    getById,
    listUsers,
    listActiveDirectory,
    updateUser,
  };
};

export const userService = createUserService();
export type UserService = ReturnType<typeof createUserService>;
