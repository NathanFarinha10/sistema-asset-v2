import { Router } from 'express';

import { authenticate, requireCapability, validateRequest } from '../../../api/middlewares';

import {
  getFinance,
  getLedger,
  getOverview,
  getProperty,
  listProposals,
  postAdvance,
  postBlock,
  postDebt,
  postDebtSituation,
  postEndLease,
  postInstallment,
  postLawsuit,
  postLawsuitStatus,
  postLease,
  postLedger,
  postNote,
  postPremises,
  postProposal,
  postRecuse,
  postRecurring,
  postReverse,
  postSale,
  postStatus,
  postUnblock,
} from './controllers/realEstateController';
import {
  advanceProposalBodySchema,
  blockBodySchema,
  createProposalBodySchema,
  debtBodySchema,
  debtParamsSchema,
  debtSituationBodySchema,
  endLeaseBodySchema,
  eventParamsSchema,
  installmentBodySchema,
  lawsuitBodySchema,
  lawsuitParamsSchema,
  lawsuitStatusBodySchema,
  leaseBodySchema,
  ledgerBodySchema,
  noteBodySchema,
  overviewQuerySchema,
  statusBodySchema,
  premisesBodySchema,
  propertyParamsSchema,
  proposalParamsSchema,
  recurringBodySchema,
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
realEstateRouter.get(
  '/properties/:id/finance',
  authenticate,
  validateRequest({ params: propertyParamsSchema }),
  getFinance,
);
realEstateRouter.post(
  '/properties/:id/lease',
  ...canManage,
  validateRequest({ params: propertyParamsSchema, body: leaseBodySchema }),
  postLease,
);
realEstateRouter.post(
  '/properties/:id/lease/end',
  ...canManage,
  validateRequest({ params: propertyParamsSchema, body: endLeaseBodySchema }),
  postEndLease,
);
realEstateRouter.post(
  '/properties/:id/premises',
  ...canManage,
  validateRequest({ params: propertyParamsSchema, body: premisesBodySchema }),
  postPremises,
);
realEstateRouter.post(
  '/properties/:id/recurring-expenses',
  ...canManage,
  validateRequest({ params: propertyParamsSchema, body: recurringBodySchema }),
  postRecurring,
);
realEstateRouter.post(
  '/properties/:id/debts',
  ...canManage,
  validateRequest({ params: propertyParamsSchema, body: debtBodySchema }),
  postDebt,
);
realEstateRouter.post(
  '/properties/:id/debts/:debtId/situation',
  ...canManage,
  validateRequest({ params: debtParamsSchema, body: debtSituationBodySchema }),
  postDebtSituation,
);
realEstateRouter.post(
  '/properties/:id/installments',
  ...canManage,
  validateRequest({ params: propertyParamsSchema, body: installmentBodySchema }),
  postInstallment,
);
realEstateRouter.post(
  '/properties/:id/lawsuits',
  ...canManage,
  validateRequest({ params: propertyParamsSchema, body: lawsuitBodySchema }),
  postLawsuit,
);
realEstateRouter.post(
  '/properties/:id/lawsuits/:lawsuitId/status',
  ...canManage,
  validateRequest({ params: lawsuitParamsSchema, body: lawsuitStatusBodySchema }),
  postLawsuitStatus,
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
  '/properties/:id/status',
  ...canManage,
  validateRequest({ params: propertyParamsSchema, body: statusBodySchema }),
  postStatus,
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
