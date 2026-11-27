import type { RequestHandler } from 'express';

import { AppError } from '@shared/errors';

import { alertService } from '../services/alertService';

/** O sino: os alertas de quem está logado (o que é dele ou foi criado por ele). */
export const listAlerts: RequestHandler = async (req, res, next) => {
  try {
    const userId = req.auth?.userId;
    if (!userId) throw new AppError('Não autenticado', 401, { code: 'UNAUTHENTICATED' });
    const alerts = await alertService.list({
      userId,
      permissions: req.auth?.permissions ?? [],
    });
    res.json({ total: alerts.length, alertas: alerts });
  } catch (error) {
    next(error);
  }
};
