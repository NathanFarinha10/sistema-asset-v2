import type { RequestHandler } from 'express';

import type { Capability } from '@shared/domain/capabilities';

import type { MeQuery } from '../schemas/accessSchemas';
import { accessService } from '../services/accessService';

const actor = (req: Parameters<RequestHandler>[0]) => req.auth?.userId ?? null;
const param = (req: Parameters<RequestHandler>[0], name: string) => String(req.params[name]);

export const getMe: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as MeQuery;
    res.json(await accessService.me(actor(req), req.auth?.permissions ?? [], query.papel));
  } catch (error) {
    next(error);
  }
};

export const getPolicy: RequestHandler = async (_req, res, next) => {
  try {
    res.json(await accessService.policy());
  } catch (error) {
    next(error);
  }
};

export const putRoleCapability: RequestHandler = async (req, res, next) => {
  try {
    const role = param(req, 'papel');
    const capability = param(req, 'capacidade') as Capability;
    await accessService.changeRoleCapability(
      role,
      capability,
      (req.body as { concedida: boolean | null }).concedida,
      actor(req),
    );
    res.json(await accessService.policy());
  } catch (error) {
    next(error);
  }
};

export const putRolePage: RequestHandler = async (req, res, next) => {
  try {
    await accessService.changeRolePage(
      param(req, 'papel'),
      param(req, 'pagina_id'),
      (req.body as { visivel: boolean | null }).visivel,
      actor(req),
    );
    res.json(await accessService.policy());
  } catch (error) {
    next(error);
  }
};

export const deleteRole: RequestHandler = async (req, res, next) => {
  try {
    await accessService.restoreRole(param(req, 'papel'));
    res.json(await accessService.policy());
  } catch (error) {
    next(error);
  }
};

export const getPerson: RequestHandler = async (req, res, next) => {
  try {
    res.json(await accessService.person(param(req, 'id')));
  } catch (error) {
    next(error);
  }
};

export const putException: RequestHandler = async (req, res, next) => {
  try {
    const body = req.body as { concedida: boolean; motivo: string };
    await accessService.setException(
      param(req, 'id'),
      param(req, 'capacidade') as Capability,
      body.concedida,
      body.motivo,
      actor(req),
    );
    res.json(await accessService.person(param(req, 'id')));
  } catch (error) {
    next(error);
  }
};

export const deleteException: RequestHandler = async (req, res, next) => {
  try {
    await accessService.removeException(param(req, 'id'), param(req, 'capacidade') as Capability);
    res.json(await accessService.person(param(req, 'id')));
  } catch (error) {
    next(error);
  }
};
