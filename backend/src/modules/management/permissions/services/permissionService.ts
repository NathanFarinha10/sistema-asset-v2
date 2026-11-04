import { AppError } from '@shared/errors';

import {
  permissionRepository as defaultPermissionRepository,
  type PermissionRepository,
} from '../repositories/permissionRepository';
import type {
  CreatePermissionInput,
  Permission,
  UpdatePermissionInput,
} from '../types/permission.types';

const PROTECTED_PERMISSION_NAME = 'Administrador';

const ensureNotProtected = (permission: Permission, action: 'editar' | 'remover') => {
  if (permission.name === PROTECTED_PERMISSION_NAME) {
    throw new AppError(`Não é permitido ${action} a permissão de Administrador`, 403, {
      code: 'PERMISSION_PROTECTED',
    });
  }
};

export const createPermissionService = (
  permissionRepository: PermissionRepository = defaultPermissionRepository,
) => {
  const list = (): Promise<Permission[]> => permissionRepository.findAll();

  const getById = async (id: string): Promise<Permission> => {
    const permission = await permissionRepository.findById(id);

    if (!permission) {
      throw new AppError('Permissão não encontrada', 404, {
        code: 'PERMISSION_NOT_FOUND',
      });
    }

    return permission;
  };

  const create = async (input: CreatePermissionInput): Promise<Permission> => {
    const existing = await permissionRepository.findByName(input.name);

    if (existing) {
      throw new AppError('Já existe uma permissão com esse nome', 409, {
        code: 'PERMISSION_NAME_TAKEN',
      });
    }

    return permissionRepository.create({
      name: input.name,
      description: input.description,
    });
  };

  const update = async (id: string, input: UpdatePermissionInput): Promise<Permission> => {
    const current = await getById(id);

    ensureNotProtected(current, 'editar');

    if (input.name && input.name !== current.name) {
      const existing = await permissionRepository.findByName(input.name);

      if (existing && existing.id !== id) {
        throw new AppError('Já existe uma permissão com esse nome', 409, {
          code: 'PERMISSION_NAME_TAKEN',
        });
      }
    }

    return permissionRepository.update(id, {
      name: input.name,
      description: input.description,
    });
  };

  const remove = async (id: string): Promise<void> => {
    const current = await getById(id);

    ensureNotProtected(current, 'remover');

    await permissionRepository.softDelete(id, new Date());
  };

  return { list, getById, create, update, remove };
};

export const permissionService = createPermissionService();
export type PermissionService = ReturnType<typeof createPermissionService>;
