import { Router } from 'express';

import { authenticate, validateRequest } from '../../../api/middlewares';

import { listCorrespondences, listSources, listUnmatched } from './controllers/sourceController';
import { correspondenceQuerySchema } from './schemas/sourceSchemas';

/**
 * Cadastro › Fontes e correspondências: só leitura. O contrato das fontes mora no catálogo
 * (`shared/domain/sources.ts`); a correspondência se escreve no dono da entidade
 * (`/registration/instruments` e `/registration/funds`).
 */
export const sourceRouter = Router();

sourceRouter.get('/', authenticate, listSources);
sourceRouter.get(
  '/correspondences',
  authenticate,
  validateRequest({ query: correspondenceQuerySchema }),
  listCorrespondences,
);
sourceRouter.get('/unmatched', authenticate, listUnmatched);
