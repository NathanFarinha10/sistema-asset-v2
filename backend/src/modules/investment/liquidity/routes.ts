import { Router } from 'express';

import { evaluateOnPublishedPortfolios } from '@shared/events/controlTriggers';

import {
  attachManagerScope,
  authenticate,
  guardFundScope,
  requireCapability,
  validateRequest,
} from '../../../api/middlewares';

import {
  getFund,
  getOverview,
  listProfiles,
  postEndProfile,
  postPolicy,
  postProfile,
  postRun,
} from './controllers/liquidityController';
import {
  endProfileBodySchema,
  idParamsSchema,
  policyBodySchema,
  profileBodySchema,
  runBodySchema,
} from './schemas/liquiditySchemas';
import { liquidityService } from './services/liquidityService';

// A carteira publicada pela ingestão reavalia a liquidez dos fundos dela.
evaluateOnPublishedPortfolios('liquidez', (fundIds, trigger) =>
  liquidityService.runAll(null, null, { fundIds, trigger }),
);

/**
 * Gestão › Controle › Liquidez (pacote controle). Todos leem; avaliar, gravar a política de caixa e o
 * perfil de liquidez de um instrumento pedem `gerir_liquidez`. A fila de resgates é a captação lançada
 * em Carteira › Movimentações.
 *
 * Escopo por gestora (ADR 0006, adendo de 16/12/2026): a liquidez é do passivo de um fundo, então a
 * pessoa só vê e age nos fundos da gestora dela. O `:id` e o `fundo_id` passam pela guarda; as
 * listas só devolvem os fundos do escopo. O perfil de liquidez é dado do instrumento (cadastro
 * mestre) e fica aberto; só as posições por fundo que o acompanham são filtradas.
 */
export const liquidityRouter = Router();

const canRead = [authenticate, attachManagerScope] as const;
const canWrite = [authenticate, requireCapability('gerir_liquidez'), attachManagerScope] as const;

liquidityRouter.get('/overview', ...canRead, getOverview);
liquidityRouter.post(
  '/runs',
  ...canWrite,
  guardFundScope({ body: ['fundo_id'] }),
  validateRequest({ body: runBodySchema }),
  postRun,
);
liquidityRouter.get(
  '/funds/:id',
  ...canRead,
  guardFundScope({ params: ['id'] }),
  validateRequest({ params: idParamsSchema }),
  getFund,
);
liquidityRouter.post(
  '/policies',
  ...canWrite,
  guardFundScope({ body: ['fundo_id'] }),
  validateRequest({ body: policyBodySchema }),
  postPolicy,
);
liquidityRouter.get('/profiles', ...canRead, listProfiles);
liquidityRouter.post(
  '/profiles',
  ...canWrite,
  validateRequest({ body: profileBodySchema }),
  postProfile,
);
liquidityRouter.post(
  '/profiles/:id/end',
  ...canWrite,
  validateRequest({ params: idParamsSchema, body: endProfileBodySchema }),
  postEndProfile,
);
