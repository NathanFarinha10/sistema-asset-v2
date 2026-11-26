import { Router } from 'express';

import { authenticate, requireCapability, validateRequest } from '../../../api/middlewares';

import {
  getHistory,
  getMonthly,
  getOverview,
  postCollection,
} from './controllers/marketController';
import {
  getCalendar,
  getPoints,
  getReferences,
  postCorrection,
  postEndSeries,
  postHoliday,
  postSeries,
  postWithdrawHoliday,
} from './controllers/referenceController';
import { historyQuerySchema, overviewQuerySchema } from './schemas/marketSchemas';
import {
  calendarQuerySchema,
  correctionBodySchema,
  createSeriesBodySchema,
  holidayBodySchema,
  holidayIdParamsSchema,
  pointsQuerySchema,
  seriesIdParamsSchema,
} from './schemas/referenceSchemas';

export { quoteCorrectionExecutor } from './services/referenceService';

/**
 * Índices, curvas e o Focus (pacote dashboard-geral, fase B): a leitura do Dashboard Geral ›
 * Mercado e a coleta pelo botão. A coleta também roda por `npm run market:collect`.
 */
export const marketRouter = Router();

marketRouter.get(
  '/overview',
  authenticate,
  validateRequest({ query: overviewQuerySchema }),
  getOverview,
);
marketRouter.get(
  '/history',
  authenticate,
  validateRequest({ query: historyQuerySchema }),
  getHistory,
);
marketRouter.get(
  '/monthly',
  authenticate,
  validateRequest({ query: overviewQuerySchema }),
  getMonthly,
);
marketRouter.post(
  '/collections',
  authenticate,
  requireCapability('coletar_mercado'),
  postCollection,
);

/**
 * Cadastro › Índices, curvas e calendários. Todos leem; escrever pede `editar_cadastro`. A
 * correção de ponto abre um pedido de aprovação (202): quem pede não aprova.
 */
const canEdit = [authenticate, requireCapability('editar_cadastro')] as const;

marketRouter.get('/references', authenticate, getReferences);
marketRouter.post(
  '/series',
  ...canEdit,
  validateRequest({ body: createSeriesBodySchema }),
  postSeries,
);
marketRouter.get(
  '/series/:id/points',
  authenticate,
  validateRequest({ params: seriesIdParamsSchema, query: pointsQuerySchema }),
  getPoints,
);
marketRouter.post(
  '/series/:id/end',
  ...canEdit,
  validateRequest({ params: seriesIdParamsSchema }),
  postEndSeries,
);
marketRouter.post(
  '/series/:id/corrections',
  ...canEdit,
  validateRequest({ params: seriesIdParamsSchema, body: correctionBodySchema }),
  postCorrection,
);
marketRouter.get(
  '/calendar',
  authenticate,
  validateRequest({ query: calendarQuerySchema }),
  getCalendar,
);
marketRouter.post(
  '/calendar/holidays',
  ...canEdit,
  validateRequest({ body: holidayBodySchema }),
  postHoliday,
);
marketRouter.post(
  '/calendar/holidays/:id/withdraw',
  ...canEdit,
  validateRequest({ params: holidayIdParamsSchema }),
  postWithdrawHoliday,
);
