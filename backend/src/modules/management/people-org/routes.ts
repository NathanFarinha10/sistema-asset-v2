import { Router } from 'express';

import { authenticate, requireCapability, validateRequest } from '../../../api/middlewares';

import {
  addMember,
  closeUnit,
  createJobTitle,
  createUnit,
  endMember,
  getOrganization,
  updateJobTitle,
  updateUnit,
} from './controllers/orgController';
import {
  createUnitBodySchema,
  endBodySchema,
  idParamsSchema,
  jobTitleBodySchema,
  membershipBodySchema,
  updateJobTitleBodySchema,
  updateUnitBodySchema,
} from './schemas/orgSchemas';

/**
 * Gestão › Organização (ADR 0012): o organograma do grupo (grupo, gestoras e áreas), os cargos
 * e as pessoas em cada unidade. Ler é livre para quem está logado; mudar pede a capacidade
 * `editar_organizacao`.
 */
export const orgRouter = Router();

const canEdit = [authenticate, requireCapability('editar_organizacao')];

orgRouter.get('/', authenticate, getOrganization);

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
