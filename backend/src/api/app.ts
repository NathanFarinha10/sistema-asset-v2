import cookieParser from 'cookie-parser';
import express, { type NextFunction, type Request, type Response } from 'express';
import swaggerUi from 'swagger-ui-express';
import { assetRouter } from '@modules/investment/assets/routes';
import {
  proposalApprovalExecutor,
  realEstateRouter,
  saleExecutor,
  saleReversalExecutor,
} from '@modules/investment/real-estate/routes';
import { realEstateEquityRouter } from '@modules/investment/real-estate-equity/routes';
import { closingRouter } from '@modules/investment/closing/routes';
import { breachExceptionExecutor, complianceRouter } from '@modules/investment/compliance/routes';
import { fundOverviewRouter } from '@modules/investment/funds/routes';
import {
  assetEventAnnulmentExecutor,
  assetEventExecutor,
  eventRouter,
  quotaEventAnnulmentExecutor,
  quotaEventExecutor,
} from '@modules/investment/events/routes';
import {
  dailyPublicationExecutor,
  dailyVoidExecutor,
  ingestionRouter,
} from '@modules/investment/ingestion/routes';
import { capitalFlowsRouter } from '@modules/investment/capital-flows/routes';
import { liabilitiesRouter } from '@modules/investment/liabilities/routes';
import {
  manualPriceAnnulmentExecutor,
  manualPriceExecutor,
  priceRouter,
} from '@modules/investment/prices/routes';
import { liquidityRouter } from '@modules/investment/liquidity/routes';
import { riskRouter } from '@modules/investment/risk/routes';
import { statementsRouter } from '@modules/investment/statements/routes';
import { ledgerRouter, reversalExecutor } from '@modules/investment/ledger/routes';
import { performanceRouter } from '@modules/investment/performance/routes';
import {
  breakJustificationExecutor,
  reconciliationRouter,
} from '@modules/investment/reconciliation/routes';
import { tradingRouter } from '@modules/investment/trading/routes';
import { underlyingsRouter } from '@modules/investment/underlyings/routes';
import {
  analysisDecisionExecutor,
  methodologyExecutor,
} from '@modules/investment/underlyings/services/creditDecisionService';
import { refreshAccessPolicy } from '@modules/management/access/middleware/refreshAccessPolicy';
import { accessRouter } from '@modules/management/access/routes';
import { auditTrail } from '@modules/management/audit/middleware/auditTrail';
import { auditRouter } from '@modules/management/audit/routes';
import { authRouter } from '@modules/management/auth/routes';
import { metricsCatalogRouter } from '@modules/management/metrics-catalog/routes';
import { panelRouter } from '@modules/management/panels/routes';
import { orgRouter } from '@modules/management/people-org/routes';
import { permissionRouter } from '@modules/management/permissions/routes';
import { userRouter } from '@modules/management/users/routes';
import { relationRouter } from '@modules/opportunity/investor-relations/routes';
import { pipelineRouter, stageApprovalExecutor } from '@modules/opportunity/pipelines/routes';
import { productRouter } from '@modules/opportunity/products/routes';
import { classificationRouter } from '@modules/registration/classifications/routes';
import { classKindExecutor, fundRouter } from '@modules/registration/fund-structures/routes';
import {
  instrumentRouter,
  mergeExecutor,
  splitExecutor,
} from '@modules/registration/instruments/routes';
import {
  marketRouter,
  quoteCorrectionExecutor,
} from '@modules/registration/market-references/routes';
import { issuerRouter } from '@modules/registration/issuers/routes';
import { managerRouter } from '@modules/registration/managers/routes';
import { personRouter } from '@modules/registration/people/routes';
import { providerRouter } from '@modules/registration/providers/routes';
import { sourceRouter } from '@modules/registration/sources/routes';
import { agendaRouter } from '@modules/task/agenda/routes';
import { alertRouter } from '@modules/task/alerts/routes';
import { approvalRouter } from '@modules/task/approvals/routes';
import { queueRouter } from '@modules/task/queues/routes';
import { requestRouter } from '@modules/task/requests/routes';
import { registerApprovalExecutor } from '@shared/domain/approvals';

import { corsMiddleware, csrfOriginGuard, errorHandler, notFoundHandler } from './middlewares';
import swaggerDocument from './swagger/swagger.json';

// Cada módulo dono de dado registra quem executa o seu pedido aprovado (segundo olho).
registerApprovalExecutor(reversalExecutor);
registerApprovalExecutor(mergeExecutor);
registerApprovalExecutor(splitExecutor);
registerApprovalExecutor(classKindExecutor);
registerApprovalExecutor(quoteCorrectionExecutor);
registerApprovalExecutor(breakJustificationExecutor);
registerApprovalExecutor(dailyPublicationExecutor);
registerApprovalExecutor(dailyVoidExecutor);
registerApprovalExecutor(quotaEventExecutor);
registerApprovalExecutor(quotaEventAnnulmentExecutor);
registerApprovalExecutor(assetEventExecutor);
registerApprovalExecutor(assetEventAnnulmentExecutor);
registerApprovalExecutor(manualPriceExecutor);
registerApprovalExecutor(manualPriceAnnulmentExecutor);
registerApprovalExecutor(breachExceptionExecutor);
registerApprovalExecutor(proposalApprovalExecutor);
registerApprovalExecutor(saleExecutor);
registerApprovalExecutor(saleReversalExecutor);
registerApprovalExecutor(analysisDecisionExecutor);
registerApprovalExecutor(methodologyExecutor);
registerApprovalExecutor(stageApprovalExecutor);

export const app = express();

app.use(corsMiddleware);
app.use(express.json());
app.use(cookieParser());
app.use(
  '/docs',
  (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  },
  swaggerUi.serve,
  swaggerUi.setup(swaggerDocument),
);

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', mensagem: 'Servidor está em execução' });
});

app.use(csrfOriginGuard);
// A política de acesso (ajustes do Administrador) fica carregada para conferir as capacidades.
if (process.env.NODE_ENV !== 'test') app.use(refreshAccessPolicy);
// A trilha de auditoria: toda escrita feita por pessoa logada, gravada ao fim do pedido.
app.use(auditTrail);

// Rascunho do portal: só os módulos de acesso de `management`. Os domínios de
// negócio (ADR 0006) entram módulo a módulo, pelo protocolo de migração.
app.use('/auth', authRouter);
app.use('/permissions', permissionRouter);
app.use('/users', userRouter);
app.use('/management/audit', auditRouter);
app.use('/management/access', accessRouter);
app.use('/management/organization', orgRouter);
app.use('/management/metrics', metricsCatalogRouter);
app.use('/management/panels', panelRouter);
app.use('/opportunity/products', productRouter);
app.use('/opportunity/pipelines', pipelineRouter);
app.use('/opportunity/investor-relations', relationRouter);
app.use('/registration/instruments', instrumentRouter);
app.use('/registration/funds', fundRouter);
app.use('/registration/issuers', issuerRouter);
app.use('/registration/people', personRouter);
app.use('/registration/managers', managerRouter);
app.use('/registration/providers', providerRouter);
app.use('/registration/classifications', classificationRouter);
app.use('/registration/market', marketRouter);
app.use('/registration/sources', sourceRouter);
app.use('/investment/ingestion', ingestionRouter);
app.use('/investment/ledger', ledgerRouter);
app.use('/investment/funds', fundOverviewRouter);
app.use('/investment/assets', assetRouter);
app.use('/investment/real-estate', realEstateRouter);
app.use('/investment/real-estate-equity', realEstateEquityRouter);
app.use('/investment/underlyings', underlyingsRouter);
app.use('/investment/trading', tradingRouter);
app.use('/investment/closing', closingRouter);
app.use('/investment/reconciliation', reconciliationRouter);
app.use('/investment/events', eventRouter);
app.use('/investment/performance', performanceRouter);
app.use('/investment/compliance', complianceRouter);
app.use('/investment/liquidity', liquidityRouter);
app.use('/investment/risk', riskRouter);
app.use('/investment/statements', statementsRouter);
app.use('/investment/liabilities', liabilitiesRouter);
app.use('/investment/capital-flows', capitalFlowsRouter);
app.use('/investment/prices', priceRouter);
app.use('/task/queues', queueRouter);
app.use('/task/agenda', agendaRouter);
app.use('/task/approvals', approvalRouter);
app.use('/task/alerts', alertRouter);
app.use('/task/requests', requestRouter);

app.use(notFoundHandler);
app.use(errorHandler);
