import { logger } from '@shared/logger';

import { prisma } from './prisma';

/**
 * A porta de gravação da trilha de auditoria (Gestão › Auditoria). Mora em `shared` porque quem
 * grava são módulos diferentes: o `auditTrail`, que registra as escritas, e o módulo de acesso,
 * que registra entrada, saída e senha. A leitura é só do módulo de Auditoria.
 *
 * A trilha é só de acréscimo: não há função que altere ou apague uma linha.
 */

export interface NewAuditEvent {
  /** `acao` (escrita na API) ou `acesso` (entrada, saída, senha). */
  kind: 'acao' | 'acesso';
  userId: string | null;
  actorEmail: string | null;
  action: string;
  summary: string;
  area: string | null;
  entity: string | null;
  entityId: string | null;
  statusCode: number | null;
  outcome: 'ok' | 'recusada' | 'erro';
  ip: string | null;
}

/**
 * Grava uma linha. A trilha nunca derruba o pedido de quem age: se a gravação falhar, o erro vai
 * para o log e a ação segue.
 */
export async function recordAuditEvent(event: NewAuditEvent): Promise<void> {
  try {
    await prisma.auditEvent.create({ data: event });
  } catch (error) {
    logger.error('audit.record_failed', {
      action: event.action,
      message: error instanceof Error ? error.message : String(error),
    });
  }
}
