import { Router } from 'express';

import { authenticate, requireCapability, validateRequest } from '../../../api/middlewares';

import {
  getLedger,
  getOverview,
  getProperty,
  listProposals,
  postAdvance,
  postBlock,
  postLedger,
  postNote,
  postProposal,
  postRecuse,
  postReverse,
  postSale,
  postUnblock,
} from './controllers/realEstateController';
import {
  advanceProposalBodySchema,
  blockBodySchema,
  createProposalBodySchema,
  eventParamsSchema,
  ledgerBodySchema,
  noteBodySchema,
  overviewQuerySchema,
  propertyParamsSchema,
  proposalParamsSchema,
  recuseProposalBodySchema,
  reverseBodySchema,
  saleBodySchema,
  unblockBodySchema,
} from './schemas/realEstateSchemas';

/**
 * Operação › Monitoramento › Imóveis (Real Estate Assets): a visão dos imóveis pela carteira e o
 * ciclo comercial por fatos que só se acrescentam. Ler é livre; escrever pede `gerir_imoveis`, e
 * aprovar a proposta, registrar e estornar a venda passam pelo segundo olho de outra pessoa.
 */
export const realEstateRouter = Router();

const canManage = [authenticate, requireCapability('gerir_imoveis')] as const;

realEstateRouter.get(
  '/',
  authenticate,
  validateRequest({ query: overviewQuerySchema }),
  getOverview,
);
realEstateRouter.get(
  '/proposals',
  authenticate,
  validateRequest({ query: overviewQuerySchema }),
  listProposals,
);
realEstateRouter.get(
  '/properties/:id',
  authenticate,
  validateRequest({ params: propertyParamsSchema }),
  getProperty,
);
realEstateRouter.get(
  '/properties/:id/ledger',
  authenticate,
  validateRequest({ params: propertyParamsSchema }),
  getLedger,
);
realEstateRouter.post(
  '/properties/:id/ledger',
  ...canManage,
  validateRequest({ params: propertyParamsSchema, body: ledgerBodySchema }),
  postLedger,
);
realEstateRouter.post(
  '/properties/:id/proposals',
  ...canManage,
  validateRequest({ params: propertyParamsSchema, body: createProposalBodySchema }),
  postProposal,
);
realEstateRouter.post(
  '/properties/:id/sale',
  ...canManage,
  validateRequest({ params: propertyParamsSchema, body: saleBodySchema }),
  postSale,
);
realEstateRouter.post(
  '/properties/:id/block',
  ...canManage,
  validateRequest({ params: propertyParamsSchema, body: blockBodySchema }),
  postBlock,
);
realEstateRouter.post(
  '/properties/:id/unblock',
  ...canManage,
  validateRequest({ params: propertyParamsSchema, body: unblockBodySchema }),
  postUnblock,
);
realEstateRouter.post(
  '/properties/:id/notes',
  ...canManage,
  validateRequest({ params: propertyParamsSchema, body: noteBodySchema }),
  postNote,
);
realEstateRouter.post(
  '/proposals/:proposalId/advance',
  ...canManage,
  validateRequest({ params: proposalParamsSchema, body: advanceProposalBodySchema }),
  postAdvance,
);
realEstateRouter.post(
  '/proposals/:proposalId/recuse',
  ...canManage,
  validateRequest({ params: proposalParamsSchema, body: recuseProposalBodySchema }),
  postRecuse,
);
realEstateRouter.post(
  '/events/:eventId/reverse',
  ...canManage,
  validateRequest({ params: eventParamsSchema, body: reverseBodySchema }),
  postReverse,
);

/** Os executores dos pedidos de aprovação, para o `app.ts` registrar nas Aprovações. */
export {
  proposalApprovalExecutor,
  saleExecutor,
  saleReversalExecutor,
} from './services/realEstateService';
