import { Router } from 'express';

import {
  authenticate,
  requireCapability,
  uploadSingleFile,
  validateRequest,
} from '../../../api/middlewares';

import {
  getCredit,
  getLatestAssessment,
  getMethodology,
  getSeries,
  listAssessments,
  listCredits,
  postSimulation,
  runAssessment,
} from './controllers/creditController';
import {
  getServicerTemplate,
  listServicerBatches,
  postServicerFile,
  previewServicerFile,
  reprocessServicerBatch,
} from './controllers/servicerController';
import {
  assessmentBodySchema,
  creditParamsSchema,
  creditQuerySchema,
  runsQuerySchema,
  simulationBodySchema,
} from './schemas/creditSchemas';
import {
  servicerBatchParamsSchema,
  servicerListQuerySchema,
  servicerUploadBodySchema,
} from './schemas/servicerSchemas';

/** O arquivo da servicer é uma planilha de algumas centenas de linhas; mais que isso não é a carteira. */
const upload = uploadSingleFile('arquivo', {
  maxBytes: 5 * 1024 * 1024,
  extensions: ['.csv', '.txt'],
});

/**
 * Operação › Lastros: as CCIs (pacote gestao-de-ccis). Os fatos entram pela carga do sistema anterior
 * e pelo arquivo mensal da servicer (`/servicer-files`: prévia, envio, reprocessamento e histórico,
 * que pedem `enviar_arquivo`). O motor de crédito (rating, provisão e indicadores, versão da
 * metodologia gravada) roda por `POST /assessments`, que pede `gerir_credito`; a tela lê a execução
 * gravada e não refaz a conta (ADR 0008). A metodologia é lida aqui e muda por versão nova (Gestão ›
 * Metodologias, etapa seguinte).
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
underlyingsRouter.post(
  '/simulation',
  authenticate,
  validateRequest({ body: simulationBodySchema }),
  postSimulation,
);
underlyingsRouter.get(
  '/series',
  authenticate,
  validateRequest({ query: creditQuerySchema }),
  getSeries,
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

const canSend = requireCapability('enviar_arquivo');
underlyingsRouter.get('/servicer-files/template', authenticate, getServicerTemplate);
underlyingsRouter.get(
  '/servicer-files',
  authenticate,
  validateRequest({ query: servicerListQuerySchema }),
  listServicerBatches,
);
underlyingsRouter.post(
  '/servicer-files/preview',
  authenticate,
  canSend,
  upload,
  validateRequest({ body: servicerUploadBodySchema }),
  previewServicerFile,
);
underlyingsRouter.post(
  '/servicer-files',
  authenticate,
  canSend,
  upload,
  validateRequest({ body: servicerUploadBodySchema }),
  postServicerFile,
);
underlyingsRouter.post(
  '/servicer-files/:id/reprocess',
  authenticate,
  canSend,
  validateRequest({ params: servicerBatchParamsSchema }),
  reprocessServicerBatch,
);

underlyingsRouter.get(
  '/:id',
  authenticate,
  validateRequest({ params: creditParamsSchema, query: creditQuerySchema }),
  getCredit,
);
