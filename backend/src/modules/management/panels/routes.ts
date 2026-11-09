import { Router } from 'express';

import { authenticate, validateRequest } from '../../../api/middlewares';

import {
  archivePanel,
  createPanel,
  duplicatePanel,
  getPanel,
  listCardTypes,
  listPanels,
  patchPanel,
} from './controllers/panelController';
import {
  newPanelBodySchema,
  panelIdParamsSchema,
  panelPatchBodySchema,
} from './schemas/panelSchemas';

/**
 * Dashboard Geral › Painéis salvos (pacote dashboard-geral, fase C). Cada pessoa cria os seus;
 * o compartilhado abre para quem está logado, só para leitura. Não há capacidade: o dono decide.
 */
export const panelRouter = Router();

panelRouter.get('/', authenticate, listPanels);
panelRouter.get('/card-types', authenticate, listCardTypes);
panelRouter.post('/', authenticate, validateRequest({ body: newPanelBodySchema }), createPanel);
panelRouter.get('/:id', authenticate, validateRequest({ params: panelIdParamsSchema }), getPanel);
panelRouter.patch(
  '/:id',
  authenticate,
  validateRequest({ params: panelIdParamsSchema, body: panelPatchBodySchema }),
  patchPanel,
);
panelRouter.post(
  '/:id/archive',
  authenticate,
  validateRequest({ params: panelIdParamsSchema }),
  archivePanel,
);
panelRouter.post(
  '/:id/duplicate',
  authenticate,
  validateRequest({ params: panelIdParamsSchema }),
  duplicatePanel,
);
