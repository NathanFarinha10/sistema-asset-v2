import type { RequestHandler } from 'express';

import { AppError } from '@shared/errors';

import { userService } from '../services/userService';
import type { CreatedUser } from '../types/user.types';

const toUserResponse = (user: CreatedUser) => ({
  id: user.id,
  nome: user.name,
  email: user.email,
  status: user.status,
  telefone: user.phone ?? null,
  ultimo_login: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
  criado_em: user.createdAt.toISOString(),
  permissoes: user.permissions,
  areas: user.areas,
  todas_as_gestoras: user.scopeAll,
  gestoras: user.managers.map((manager) => ({ id: manager.id, nome: manager.name })),
});

export const createUser: RequestHandler = async (req, res, next) => {
  try {
    const user = await userService.createUser({
      name: req.body.nome,
      email: req.body.email,
      phone: req.body.telefone ?? null,
      permissionIds: req.body.permissoes_ids,
    });

    res.status(201).json({ usuario: toUserResponse(user) });
  } catch (error) {
    next(error);
  }
};

export const assignPermission: RequestHandler<{ id: string; permissionId: string }> = async (
  req,
  res,
  next,
) => {
  try {
    await userService.assignPermission(req.params.id, req.params.permissionId);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

export const removePermission: RequestHandler<{ id: string; permissionId: string }> = async (
  req,
  res,
  next,
) => {
  try {
    await userService.removePermission(req.params.id, req.params.permissionId);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

export const assignArea: RequestHandler<{ id: string; areaSlug: string }> = async (
  req,
  res,
  next,
) => {
  try {
    await userService.assignArea(req.params.id, req.params.areaSlug);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

export const removeArea: RequestHandler<{ id: string; areaSlug: string }> = async (
  req,
  res,
  next,
) => {
  try {
    await userService.removeArea(req.params.id, req.params.areaSlug);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

export const listUsers: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as {
      pagina: number;
      por_pagina: number;
      id?: string;
      nome?: string;
      email?: string;
      status?: string;
    };

    const result = await userService.listUsers({
      page: query.pagina,
      pageSize: query.por_pagina,
      id: query.id,
      name: query.nome,
      email: query.email,
      statusName: query.status,
    });

    res.status(200).json({
      usuarios: result.items.map(toUserResponse),
      paginacao: {
        pagina: result.page,
        por_pagina: result.pageSize,
        total: result.total,
        total_paginas: result.totalPages,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const listUserDirectory: RequestHandler = async (_req, res, next) => {
  try {
    const users = await userService.listActiveDirectory();
    res.status(200).json({
      usuarios: users.map((user) => ({ id: user.id, nome: user.name })),
    });
  } catch (error) {
    next(error);
  }
};

export const updateUser: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const body = req.body as {
      nome?: string;
      email?: string;
      telefone?: string | null;
      status?: string;
      todas_as_gestoras?: boolean;
    };

    const user = await userService.updateUser(req.params.id, {
      name: body.nome,
      email: body.email,
      phone: body.telefone,
      statusName: body.status,
      scopeAll: body.todas_as_gestoras,
    });

    res.status(200).json({ usuario: toUserResponse(user) });
  } catch (error) {
    next(error);
  }
};

export const me: RequestHandler = async (req, res, next) => {
  try {
    if (!req.auth) {
      throw new AppError('Não autenticado', 401, { code: 'UNAUTHENTICATED' });
    }

    const user = await userService.getById(req.auth.userId);

    res.status(200).json({ usuario: toUserResponse(user) });
  } catch (error) {
    next(error);
  }
};
