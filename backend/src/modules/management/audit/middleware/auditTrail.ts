import type { RequestHandler } from 'express';

import { recordAuditEvent } from '@shared/database/auditLog';

import { describeRoute, isWriteMethod, outcomeOf } from '../utils/auditRules';

/**
 * Grava, ao fim de cada escrita feita por pessoa logada, quem fez o quê, onde e com que
 * resultado. Fica antes dos módulos e age no `finish` da resposta, quando a rota que atendeu e a
 * pessoa autenticada já são conhecidas.
 *
 * - Só escrita (POST, PUT, PATCH, DELETE). Leitura não entra.
 * - Nunca guarda o corpo nem a query: o conteúdo pode ser dado pessoal ou segredo.
 * - Pedido sem pessoa autenticada não entra aqui; entrada, saída e senha têm o próprio registro
 *   em `recordAuditEvent`, feito pelo módulo de acesso.
 * - A gravação é fora do caminho do pedido e nunca o derruba.
 */
export const auditTrail: RequestHandler = (req, res, next) => {
  if (!isWriteMethod(req.method)) {
    next();
    return;
  }
  res.on('finish', () => {
    const auth = req.auth;
    const routePath = req.route?.path;
    if (!auth || typeof routePath !== 'string') return;
    // O caminho real, não `req.baseUrl` nem `req.params`: o Express os desfaz quando um erro (um
    // 403, um 409) sobe pelos roteadores, e é justo a recusa que a trilha precisa registrar.
    const described = describeRoute({
      method: req.method,
      pathname: req.originalUrl.split('?')[0] ?? '',
      routePath,
    });
    void recordAuditEvent({
      kind: 'acao',
      userId: auth.userId,
      actorEmail: auth.email ?? null,
      action: described.action,
      summary: described.summary,
      area: described.area,
      entity: described.entity,
      entityId: described.entityId,
      statusCode: res.statusCode,
      outcome: outcomeOf(res.statusCode),
      ip: req.ip ?? null,
    });
  });
  next();
};
