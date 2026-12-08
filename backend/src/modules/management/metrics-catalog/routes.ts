import { Router } from 'express';

import { authenticate } from '../../../api/middlewares';

import { listMetrics } from './controllers/metricsCatalogController';

/** Catálogo de métricas (ADR 0008). Só leitura; não tem tela em Gestão. */
export const metricsCatalogRouter = Router();

metricsCatalogRouter.get('/', authenticate, listMetrics);
