import { Router } from 'express';

import { authenticate, requireCapability, validateRequest } from '../../../api/middlewares';

import {
  getCredit,
  getLatestAssessment,
  getMethodology,
  listAssessments,
  listCredits,
  runAssessment,
} from './controllers/creditController';
import {
  assessmentBodySchema,
  creditParamsSchema,
  creditQuerySchema,
  runsQuerySchema,
} from './schemas/creditSchemas';

/**
 * Operação › Lastros: as CCIs (pacote gestao-de-ccis). Os fatos entram pela carga do sistema anterior
 * e, adiante, pela ingestão do arquivo da servicer. O motor de crédito (rating, provisão e
 * indicadores, versão da metodologia gravada) roda por `POST /assessments`, que pede `gerir_credito`;
 * a tela lê a execução gravada e não refaz a conta (ADR 0008). A metodologia é lida aqui e muda por
 * versão nova (Gestão › Metodologias, etapa seguinte).
 */
export const underlyingsRouter = Router();

underlyingsRouter.get(
  '/',
  authenticate,
  validateRequest({ query: creditQuerySchema }),
  listCredits,
);

underlyingsRouter.get(
  '/methodology',
  authenticate,
  validateRequest({ query: creditQuerySchema }),
  getMethodology,
);
underlyingsRouter.get('/assessments/latest', authenticate, getLatestAssessment);
underlyingsRouter.get(
  '/assessments',
  authenticate,
  validateRequest({ query: runsQuerySchema }),
  listAssessments,
);
underlyingsRouter.post(
  '/assessments',
  authenticate,
  requireCapability('gerir_credito'),
  validateRequest({ body: assessmentBodySchema }),
  runAssessment,
);

underlyingsRouter.get(
  '/:id',
  authenticate,
  validateRequest({ params: creditParamsSchema, query: creditQuerySchema }),
  getCredit,
);
