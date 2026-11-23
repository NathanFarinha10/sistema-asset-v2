import { Router } from 'express';

import { authenticate, requireCapability, validateRequest } from '../../../api/middlewares';

import {
  getBook,
  getStatement,
  listBooks,
  postBoleta,
  reverseEntry,
} from './controllers/ledgerController';
import { getValuation, listValuations, runValuation } from './controllers/valuationController';
import {
  boletaBodySchema,
  bookQuerySchema,
  classIdParamsSchema,
  entryIdParamsSchema,
  reverseBodySchema,
  valuationBodySchema,
  valuationQuerySchema,
  valuationSeriesQuerySchema,
} from './schemas/ledgerSchemas';

/**
 * Operação › Backoffice › Livro de transações (ADR 0003 e adendo): os livros abertos, o
 * extrato, o livro num dia, a boleta e o estorno, e a cota gerencial (ADR 0008). O livro só
 * recebe acréscimos; cada cálculo da cota é uma execução gravada.
 */
export const ledgerRouter = Router();

ledgerRouter.get('/books', authenticate, listBooks);
ledgerRouter.get(
  '/classes/:classId/entries',
  authenticate,
  validateRequest({ params: classIdParamsSchema }),
  getStatement,
);
ledgerRouter.get(
  '/classes/:classId/book',
  authenticate,
  validateRequest({ params: classIdParamsSchema, query: bookQuerySchema }),
  getBook,
);
ledgerRouter.post(
  '/classes/:classId/boletas',
  authenticate,
  requireCapability('lancar_boleta'),
  validateRequest({ params: classIdParamsSchema, body: boletaBodySchema }),
  postBoleta,
);
ledgerRouter.post(
  '/classes/:classId/valuations',
  authenticate,
  requireCapability('calcular_cota'),
  validateRequest({ params: classIdParamsSchema, body: valuationBodySchema }),
  runValuation,
);
ledgerRouter.get(
  '/classes/:classId/valuation',
  authenticate,
  validateRequest({ params: classIdParamsSchema, query: valuationQuerySchema }),
  getValuation,
);
ledgerRouter.get(
  '/classes/:classId/valuations',
  authenticate,
  validateRequest({ params: classIdParamsSchema, query: valuationSeriesQuerySchema }),
  listValuations,
);
ledgerRouter.post(
  '/entries/:id/reverse',
  authenticate,
  requireCapability('estornar_lancamento'),
  validateRequest({ params: entryIdParamsSchema, body: reverseBodySchema }),
  reverseEntry,
);

/** O executor do pedido de estorno, para o `app.ts` registrar nas Aprovações. */
export { reversalExecutor } from './services/ledgerService';
export { projectDailyPortfolio } from './services/dailyProjectionService';
