import { Router } from 'express';

import { authenticate, validateRequest } from '../../../api/middlewares';

import { getDay } from './controllers/closingController';
import { dayQuerySchema } from './schemas/closingSchemas';

/**
 * Operação › Backoffice › Fechamento do dia e Dashboard Geral › Dia da operação (pacote
 * dashboard-geral). Só leitura.
 */
export const closingRouter = Router();

closingRouter.get('/day', authenticate, validateRequest({ query: dayQuerySchema }), getDay);
