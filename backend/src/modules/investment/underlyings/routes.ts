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
  getMethodologyHistory,
  postAnalysis,
  postCorrection,
  postCorrectionRelease,
  postMethodologyProposal,
  postStage,
  postStageReversal,
  postTransfer,
  postTransferReversal,
  putCollateral,
} from './controllers/decisionController';
import {
  getPaymentsSeries,
  getPaymentsTemplate,
  listPaymentBatches,
  postPaymentsFile,
  previewPaymentsFile,
  reprocessPaymentsBatch,
} from './controllers/paymentsController';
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
  analysisBodySchema,
  collateralBodySchema,
  correctionBodySchema,
  creditEventParamsSchema,
  creditFieldParamsSchema,
  creditIdParamsSchema,
  creditTransferParamsSchema,
  methodologyProposalBodySchema,
  reasonBodySchema,
  stageBodySchema,
  transferBodySchema,
} from './schemas/decisionSchemas';
import {
  paymentsBatchParamsSchema,
  paymentsListQuerySchema,
  paymentsSeriesQuerySchema,
  paymentsTemplateQuerySchema,
  paymentsUploadBodySchema,
} from './schemas/paymentsSchemas';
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
 * Operação › Monitoramento › CCIs (pacote gestao-de-ccis). Os fatos entram pela carga do sistema anterior
 * e pelo arquivo mensal da servicer (`/servicer-files`: prévia, envio, reprocessamento e histórico,
 * que pedem `enviar_arquivo`). O motor de crédito (rating, provisão e indicadores, versão da
 * metodologia gravada) roda por `POST /assessments`, que pede `gerir_credito`; a tela lê a execução
 * gravada e não refaz a conta (ADR 0008). A metodologia é lida aqui e muda por versão nova: a
 * proposta (`/methodology/proposals`) passa pelo segundo olho. O analista decide sobre a CCI
 * (`/:id/analysis`, `/execution`, `/corrections`, `/collateral`), sempre com motivo, e as decisões
 * que mudam o que se publica também passam pelo segundo olho.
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

/* Os pagamentos da carteira (recebido por mês e safra de vencimento): o arquivo por parcela, ou o mensal por veículo. */
const paymentsUpload = uploadSingleFile('arquivo', {
  maxBytes: 10 * 1024 * 1024,
  extensions: ['.csv', '.txt'],
});
underlyingsRouter.get(
  '/payments/template',
  authenticate,
  validateRequest({ query: paymentsTemplateQuerySchema }),
  getPaymentsTemplate,
);
underlyingsRouter.get(
  '/payments/series',
  authenticate,
  validateRequest({ query: paymentsSeriesQuerySchema }),
  getPaymentsSeries,
);
underlyingsRouter.get(
  '/payments/files',
  authenticate,
  validateRequest({ query: paymentsListQuerySchema }),
  listPaymentBatches,
);
underlyingsRouter.post(
  '/payments/files/preview',
  authenticate,
  canSend,
  paymentsUpload,
  validateRequest({ body: paymentsUploadBodySchema }),
  previewPaymentsFile,
);
underlyingsRouter.post(
  '/payments/files',
  authenticate,
  canSend,
  paymentsUpload,
  validateRequest({ body: paymentsUploadBodySchema }),
  postPaymentsFile,
);
underlyingsRouter.post(
  '/payments/files/:id/reprocess',
  authenticate,
  canSend,
  validateRequest({ params: paymentsBatchParamsSchema }),
  reprocessPaymentsBatch,
);

/* A metodologia nova, o que o analista decide e o que muda um número: tudo pede `gerir_credito`. */
const canManage = requireCapability('gerir_credito');
underlyingsRouter.get('/methodology/versions', authenticate, getMethodologyHistory);
underlyingsRouter.post(
  '/methodology/proposals',
  authenticate,
  canManage,
  validateRequest({ body: methodologyProposalBodySchema }),
  postMethodologyProposal,
);

underlyingsRouter.post(
  '/:id/analysis',
  authenticate,
  canManage,
  validateRequest({ params: creditIdParamsSchema, body: analysisBodySchema }),
  postAnalysis,
);
underlyingsRouter.post(
  '/:id/execution',
  authenticate,
  canManage,
  validateRequest({ params: creditIdParamsSchema, body: stageBodySchema }),
  postStage,
);
underlyingsRouter.post(
  '/:id/execution/:eventoId/reversal',
  authenticate,
  canManage,
  validateRequest({ params: creditEventParamsSchema, body: reasonBodySchema }),
  postStageReversal,
);
underlyingsRouter.post(
  '/:id/corrections',
  authenticate,
  canManage,
  validateRequest({ params: creditIdParamsSchema, body: correctionBodySchema }),
  postCorrection,
);
underlyingsRouter.post(
  '/:id/corrections/:campo/release',
  authenticate,
  canManage,
  validateRequest({ params: creditFieldParamsSchema }),
  postCorrectionRelease,
);
underlyingsRouter.put(
  '/:id/collateral',
  authenticate,
  canManage,
  validateRequest({ params: creditIdParamsSchema, body: collateralBodySchema }),
  putCollateral,
);
underlyingsRouter.post(
  '/:id/collateral/transfers',
  authenticate,
  canManage,
  validateRequest({ params: creditIdParamsSchema, body: transferBodySchema }),
  postTransfer,
);
underlyingsRouter.post(
  '/:id/collateral/transfers/:repasseId/reversal',
  authenticate,
  canManage,
  validateRequest({ params: creditTransferParamsSchema, body: reasonBodySchema }),
  postTransferReversal,
);

underlyingsRouter.get(
  '/:id',
  authenticate,
  validateRequest({ params: creditParamsSchema, query: creditQuerySchema }),
  getCredit,
);
