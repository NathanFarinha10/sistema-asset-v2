import { Router } from 'express';

import { authenticate, validateRequest } from '../../../api/middlewares';

import {
  getBook,
  getStatement,
  listBooks,
  postBoleta,
  reverseEntry,
} from './controllers/ledgerController';
import {
  boletaBodySchema,
  bookQuerySchema,
  classIdParamsSchema,
  entryIdParamsSchema,
  reverseBodySchema,
} from './schemas/ledgerSchemas';

/**
 * Operação › Backoffice › Livro de transações (ADR 0003 e adendo): os livros abertos, o
 * extrato, o livro num dia, a boleta e o estorno. O livro só recebe acréscimos.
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
  validateRequest({ params: classIdParamsSchema, body: boletaBodySchema }),
  postBoleta,
);
ledgerRouter.post(
  '/entries/:id/reverse',
  authenticate,
  validateRequest({ params: entryIdParamsSchema, body: reverseBodySchema }),
  reverseEntry,
);
