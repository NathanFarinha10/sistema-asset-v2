import { Router } from 'express';

import {
  authenticate,
  guardFundScope,
  requireCapability,
  validateRequest,
} from '../../../api/middlewares';

import { getFund, patchFlow, postAnnul, postFlow } from './controllers/capitalFlowController';
import {
  annulBodySchema,
  correctBodySchema,
  flowBodySchema,
  flowParamsSchema,
  fundParamsSchema,
} from './schemas/capitalFlowSchemas';

/**
 * Captação registrada de um fundo (aba Carteira › Movimentações do fundo). Todos leem; lançar,
 * corrigir e anular pedem `gerir_passivo`. O dashboard soma estes lançamentos: a captação não se deduz do
 * crescimento do PL.
 *
 * Escopo por gestora: as rotas de `/funds/:fundoId` passam pela guarda de fundo; as de `/flows/:id`
 * resolvem o fundo do lançamento no service e conferem o escopo antes de agir.
 */
export const capitalFlowsRouter = Router();

const canWrite = [authenticate, requireCapability('gerir_passivo')] as const;
const ofFund = guardFundScope({ params: ['fundoId'] });

capitalFlowsRouter.get(
  '/funds/:fundoId',
  authenticate,
  ofFund,
  validateRequest({ params: fundParamsSchema }),
  getFund,
);
capitalFlowsRouter.post(
  '/funds/:fundoId/flows',
  ...canWrite,
  ofFund,
  validateRequest({ params: fundParamsSchema, body: flowBodySchema }),
  postFlow,
);
capitalFlowsRouter.post(
  '/flows/:id/annul',
  ...canWrite,
  validateRequest({ params: flowParamsSchema, body: annulBodySchema }),
  postAnnul,
);
capitalFlowsRouter.patch(
  '/flows/:id',
  ...canWrite,
  validateRequest({ params: flowParamsSchema, body: correctBodySchema }),
  patchFlow,
);
