import { Router } from 'express';

import { authenticate, requireCapability, validateRequest } from '../../../api/middlewares';

import * as c from './controllers/relationController';
import {
  createContactBodySchema,
  createInteractionBodySchema,
  createPartyBodySchema,
  deleteBodySchema,
  idParamsSchema,
  movePartyBodySchema,
  partiesQuerySchema,
  searchQuerySchema,
  setStatusBodySchema,
  updateContactBodySchema,
  updatePartyBodySchema,
} from './schemas/relationSchemas';

/**
 * Oportunidades › Relações com Investidores (pedido do usuário de 9/12/2026): os cadastros de
 * Investidores e de Parceiros, o funil de prospecção e o painel. Ler é de quem vê a seção;
 * escrever pede `gerir_oportunidades`.
 */
export const relationRouter = Router();

const canEdit = [authenticate, requireCapability('gerir_oportunidades')] as const;
const id = validateRequest({ params: idParamsSchema });

relationRouter.get('/options', authenticate, c.getOptions);
relationRouter.get(
  '/people',
  authenticate,
  validateRequest({ query: searchQuerySchema }),
  c.searchPeople,
);
relationRouter.get(
  '/search',
  authenticate,
  validateRequest({ query: searchQuerySchema }),
  c.searchParties,
);
relationRouter.get('/dashboard', authenticate, c.getDashboard);

relationRouter.get(
  '/parties',
  authenticate,
  validateRequest({ query: partiesQuerySchema }),
  c.listParties,
);
relationRouter.post(
  '/parties',
  ...canEdit,
  validateRequest({ body: createPartyBodySchema }),
  c.createParty,
);
relationRouter.get('/parties/:id', authenticate, id, c.getParty);
relationRouter.patch(
  '/parties/:id',
  ...canEdit,
  validateRequest({ params: idParamsSchema, body: updatePartyBodySchema }),
  c.updateParty,
);
relationRouter.post(
  '/parties/:id/stage',
  ...canEdit,
  validateRequest({ params: idParamsSchema, body: movePartyBodySchema }),
  c.moveParty,
);
relationRouter.post(
  '/parties/:id/status',
  ...canEdit,
  validateRequest({ params: idParamsSchema, body: setStatusBodySchema }),
  c.setStatus,
);
relationRouter.post(
  '/parties/:id/delete',
  ...canEdit,
  validateRequest({ params: idParamsSchema, body: deleteBodySchema }),
  c.deleteParty,
);
relationRouter.post(
  '/parties/:id/contacts',
  ...canEdit,
  validateRequest({ params: idParamsSchema, body: createContactBodySchema }),
  c.addContact,
);
relationRouter.post(
  '/parties/:id/interactions',
  ...canEdit,
  validateRequest({ params: idParamsSchema, body: createInteractionBodySchema }),
  c.addInteraction,
);

relationRouter.patch(
  '/contacts/:id',
  ...canEdit,
  validateRequest({ params: idParamsSchema, body: updateContactBodySchema }),
  c.updateContact,
);
relationRouter.post('/contacts/:id/end', ...canEdit, id, c.endContact);
