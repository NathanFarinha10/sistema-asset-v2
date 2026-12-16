import type { Request, RequestHandler } from 'express';

import type { ManagerScope } from '@shared/domain/managerScope';
import { AppError } from '@shared/errors';

import type { ReminderActionBody } from '../schemas/alertSchemas';
import { alertService } from '../services/alertService';

/** Sem o middleware `attachManagerScope`, o escopo é vazio: a pessoa não enxerga gestora nenhuma. */
const scopeOf = (req: Request, userId: string): ManagerScope =>
  req.managerScope ?? { userId, all: false, managerCnpjs: [] };

const authenticatedUser = (req: Request): string => {
  const userId = req.auth?.userId;
  if (!userId) throw new AppError('Não autenticado', 401, { code: 'UNAUTHENTICATED' });
  return userId;
};

/** O sino: os alertas de quem está logado (o que é dele ou foi criado por ele). */
export const listAlerts: RequestHandler = async (req, res, next) => {
  try {
    const userId = authenticatedUser(req);
    const alerts = await alertService.list({
      userId,
      permissions: req.auth?.permissions ?? [],
      scope: scopeOf(req, userId),
    });
    res.json({ total: alerts.length, alertas: alerts });
  } catch (error) {
    next(error);
  }
};

/** Ler, dispensar ou adiar o lembrete que chegou ao sino. */
export const actOnReminder: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const userId = authenticatedUser(req);
    await alertService.actOnReminder(req.params.id, req.body as ReminderActionBody, {
      userId,
      permissions: req.auth?.permissions ?? [],
      scope: scopeOf(req, userId),
    });
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};
