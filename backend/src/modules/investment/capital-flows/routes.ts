import { Router } from 'express';

import { authenticate, requireCapability, validateRequest } from '../../../api/middlewares';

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
 */
export const capitalFlowsRouter = Router();

const canWrite = [authenticate, requireCapability('gerir_passivo')] as const;

capitalFlowsRouter.get(
  '/funds/:fundoId',
  authenticate,
  validateRequest({ params: fundParamsSchema }),
  getFund,
);
capitalFlowsRouter.post(
  '/funds/:fundoId/flows',
  ...canWrite,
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
