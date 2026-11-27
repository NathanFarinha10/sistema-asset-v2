import { Router } from 'express';

import { authenticate } from '../../../api/middlewares';

import { listAlerts } from './controllers/alertController';

/**
 * O sino do cabeçalho (27/11/2026): os alertas de quem está logado, calculados na hora a partir
 * do que está em aberto. Só leitura; não há o que gravar.
 */
export const alertRouter = Router();

alertRouter.get('/', authenticate, listAlerts);
