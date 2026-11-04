import type { RequestHandler } from 'express';

import { permissionService } from '../services/permissionService';
import type { Permission } from '../types/permission.types';

const toPermissionResponse = (permission: Permission) => ({
  id: permission.id,
  nome: permission.name,
  descricao: permission.description,
  criado_em: permission.createdAt.toISOString(),
  atualizado_em: permission.updatedAt.toISOString(),
});

export const listPermissions: RequestHandler = async (_req, res, next) => {
  try {
    const permissions = await permissionService.list();

    res.status(200).json({ permissoes: permissions.map(toPermissionResponse) });
  } catch (error) {
    next(error);
  }
};

export const getPermission: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const permission = await permissionService.getById(req.params.id);

    res.status(200).json({ permissao: toPermissionResponse(permission) });
  } catch (error) {
    next(error);
  }
};

export const createPermission: RequestHandler = async (req, res, next) => {
  try {
    const permission = await permissionService.create({
      name: req.body.nome,
      description: req.body.descricao,
    });

    res.status(201).json({ permissao: toPermissionResponse(permission) });
  } catch (error) {
    next(error);
  }
};

export const updatePermission: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const permission = await permissionService.update(req.params.id, {
      name: req.body.nome,
      description: req.body.descricao,
    });

    res.status(200).json({ permissao: toPermissionResponse(permission) });
  } catch (error) {
    next(error);
  }
};

export const deletePermission: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    await permissionService.remove(req.params.id);

    res.status(204).send();
  } catch (error) {
    next(error);
  }
};
