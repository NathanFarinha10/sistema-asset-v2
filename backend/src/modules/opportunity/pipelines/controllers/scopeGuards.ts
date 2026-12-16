import type { RequestHandler } from 'express';

import { getManagerScope } from '../../../../api/middlewares';
import type { PipelineOwnedKind } from '../repositories/scopeRepository';
import { pipelineScopeService } from '../services/scopeService';

/**
 * A guarda das rotas de um recurso dos funis (oportunidade, fundo em estruturação, atividade,
 * documento, participante, aprovação, fundo operacionalizado, meta): resolve os fundos a que o
 * recurso aponta e confere a gestora da pessoa. Recurso sem fundo é de todos; fora da gestora, 403
 * `FORA_DA_GESTORA`. Vem depois de `authenticate`.
 */
export const guardPipelineOf =
  (kind: PipelineOwnedKind, param = 'id'): RequestHandler =>
  async (req, _res, next) => {
    try {
      await pipelineScopeService.assertOwned(
        await getManagerScope(req),
        kind,
        String(req.params[param] ?? ''),
      );
      next();
    } catch (error) {
      next(error);
    }
  };
