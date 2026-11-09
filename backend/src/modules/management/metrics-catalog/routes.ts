import { Router } from 'express';

import { authenticate } from '../../../api/middlewares';

import { listMetrics } from './controllers/metricsCatalogController';

/** Gestão › Catálogo de métricas (ADR 0008). Só leitura. */
export const metricsCatalogRouter = Router();

metricsCatalogRouter.get('/', authenticate, listMetrics);
