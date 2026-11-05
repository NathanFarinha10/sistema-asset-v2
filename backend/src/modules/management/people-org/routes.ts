import { Router } from 'express';

import { authenticate, requireCapability, validateRequest } from '../../../api/middlewares';

import {
  addDeskFund,
  addMember,
  closeUnit,
  createJobTitle,
  createUnit,
  endDeskFund,
  endMember,
  getOrganization,
  listDesks,
  updateJobTitle,
  updateUnit,
} from './controllers/orgController';
import {
  createUnitBodySchema,
  deskFundBodySchema,
  endBodySchema,
  idParamsSchema,
  jobTitleBodySchema,
  membershipBodySchema,
  updateJobTitleBodySchema,
  updateUnitBodySchema,
} from './schemas/orgSchemas';

/**
 * Gestão › Organização (ADR 0012): o organograma do grupo, os cargos, as pessoas em cada
 * unidade e os fundos de cada mesa. Ler é livre para quem está logado; mudar pede a
 * capacidade `editar_organizacao`.
 */
export const orgRouter = Router();

const canEdit = [authenticate, requireCapability('editar_organizacao')];

orgRouter.get('/', authenticate, getOrganization);
orgRouter.get('/desks', authenticate, listDesks);

orgRouter.post('/units', ...canEdit, validateRequest({ body: createUnitBodySchema }), createUnit);
orgRouter.patch(
  '/units/:id',
  ...canEdit,
  validateRequest({ params: idParamsSchema, body: updateUnitBodySchema }),
  updateUnit,
);
orgRouter.post(
  '/units/:id/close',
  ...canEdit,
  validateRequest({ params: idParamsSchema }),
  closeUnit,
);

orgRouter.post(
  '/job-titles',
  ...canEdit,
  validateRequest({ body: jobTitleBodySchema }),
  createJobTitle,
);
orgRouter.patch(
  '/job-titles/:id',
  ...canEdit,
  validateRequest({ params: idParamsSchema, body: updateJobTitleBodySchema }),
  updateJobTitle,
);

orgRouter.post(
  '/memberships',
  ...canEdit,
  validateRequest({ body: membershipBodySchema }),
  addMember,
);
orgRouter.post(
  '/memberships/:id/end',
  ...canEdit,
  validateRequest({ params: idParamsSchema, body: endBodySchema }),
  endMember,
);

orgRouter.post(
  '/desk-funds',
  ...canEdit,
  validateRequest({ body: deskFundBodySchema }),
  addDeskFund,
);
orgRouter.post(
  '/desk-funds/:id/end',
  ...canEdit,
  validateRequest({ params: idParamsSchema, body: endBodySchema }),
  endDeskFund,
);
