import cookieParser from 'cookie-parser';
import express, { type NextFunction, type Request, type Response } from 'express';
import swaggerUi from 'swagger-ui-express';
import { assetRouter } from '@modules/investment/assets/routes';
import { closingRouter } from '@modules/investment/closing/routes';
import { fundOverviewRouter } from '@modules/investment/funds/routes';
import { ingestionRouter } from '@modules/investment/ingestion/routes';
import { ledgerRouter } from '@modules/investment/ledger/routes';
import { tradingRouter } from '@modules/investment/trading/routes';
import { authRouter } from '@modules/management/auth/routes';
import { metricsCatalogRouter } from '@modules/management/metrics-catalog/routes';
import { panelRouter } from '@modules/management/panels/routes';
import { orgRouter } from '@modules/management/people-org/routes';
import { permissionRouter } from '@modules/management/permissions/routes';
import { userRouter } from '@modules/management/users/routes';
import { classificationRouter } from '@modules/registration/classifications/routes';
import { fundRouter } from '@modules/registration/fund-structures/routes';
import { instrumentRouter } from '@modules/registration/instruments/routes';
import { marketRouter } from '@modules/registration/market-references/routes';
import { issuerRouter } from '@modules/registration/issuers/routes';
import { queueRouter } from '@modules/task/queues/routes';

import { corsMiddleware, csrfOriginGuard, errorHandler, notFoundHandler } from './middlewares';
import swaggerDocument from './swagger/swagger.json';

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

// Rascunho do portal: só os módulos de acesso de `management`. Os domínios de
// negócio (ADR 0006) entram módulo a módulo, pelo protocolo de migração.
app.use('/auth', authRouter);
app.use('/permissions', permissionRouter);
app.use('/users', userRouter);
app.use('/management/organization', orgRouter);
app.use('/management/metrics', metricsCatalogRouter);
app.use('/management/panels', panelRouter);
app.use('/registration/instruments', instrumentRouter);
app.use('/registration/funds', fundRouter);
app.use('/registration/issuers', issuerRouter);
app.use('/registration/classifications', classificationRouter);
app.use('/registration/market', marketRouter);
app.use('/investment/ingestion', ingestionRouter);
app.use('/investment/ledger', ledgerRouter);
app.use('/investment/funds', fundOverviewRouter);
app.use('/investment/assets', assetRouter);
app.use('/investment/trading', tradingRouter);
app.use('/investment/closing', closingRouter);
app.use('/task/queues', queueRouter);

app.use(notFoundHandler);
app.use(errorHandler);
