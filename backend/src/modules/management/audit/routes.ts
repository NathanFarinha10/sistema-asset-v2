import { Router } from 'express';

import { authenticate, requireCapability, validateRequest } from '../../../api/middlewares';

import { getEvents, getExport, getOptions } from './controllers/auditController';
import { eventsQuerySchema, exportQuerySchema } from './schemas/auditSchemas';

/**
 * Gestão › Auditoria: a trilha de ações e acessos. Só leitura, e só de quem tem `ver_auditoria`
 * (Administrador e Diretor de risco e compliance). Não há rota que altere ou apague uma linha:
 * a trilha só recebe acréscimos, gravados por `@shared/database/auditLog` (o `auditTrail` e o
 * módulo de acesso).
 */
export const auditRouter = Router();

const canSee = [authenticate, requireCapability('ver_auditoria')] as const;

auditRouter.get('/options', ...canSee, getOptions);
auditRouter.get('/events', ...canSee, validateRequest({ query: eventsQuerySchema }), getEvents);
auditRouter.get('/export', ...canSee, validateRequest({ query: exportQuerySchema }), getExport);
