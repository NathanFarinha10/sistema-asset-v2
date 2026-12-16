import { Router } from 'express';

import { attachManagerScope, authenticate, validateRequest } from '../../../api/middlewares';

import { actOnReminder, listAlerts } from './controllers/alertController';
import { reminderActionBodySchema, reminderIdParamsSchema } from './schemas/alertSchemas';

/**
 * O sino do cabeçalho (27/11/2026): os alertas de quem está logado, calculados na hora a partir
 * do que está em aberto, dentro das gestoras que a pessoa enxerga. A única escrita é o que a pessoa
 * faz com um lembrete de tarefa (ler, adiar, dispensar), guardado por pessoa (16/12/2026).
 */
export const alertRouter = Router();

alertRouter.get('/', authenticate, attachManagerScope, listAlerts);
alertRouter.post(
  '/reminders/:id',
  authenticate,
  attachManagerScope,
  validateRequest({ params: reminderIdParamsSchema, body: reminderActionBodySchema }),
  actOnReminder,
);
