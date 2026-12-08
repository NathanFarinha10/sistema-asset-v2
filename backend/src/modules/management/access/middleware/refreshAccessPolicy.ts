import type { RequestHandler } from 'express';

import { accessService } from '../services/accessService';

/**
 * Mantém a política de acesso carregada e recente antes de qualquer rota conferir capacidade.
 * Erro de leitura não derruba o pedido: o serviço segue com o que já tem (ou com o padrão).
 */
export const refreshAccessPolicy: RequestHandler = (_req, _res, next) => {
  accessService.ensureFresh().then(
    () => next(),
    () => next(),
  );
};
