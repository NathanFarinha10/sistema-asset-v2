import { addBusinessDays } from '@shared/domain/calendar';

import type { PendencyKind } from '../types/dataPendency.types';
import { PENDENCY_SLA, type QueuePriority } from '../types/queue.types';

import type { PendencyDraft } from './fromLoadReports';

/** Um item aberto já na fila, com a chave de duplicidade. */
export interface OpenQueueItemRef {
  id: string;
  kind: string;
  dedupeKey: string;
}

export interface PendencyToCreate extends PendencyDraft {
  priority: QueuePriority;
  dueDate: string;
}

export interface PendencySyncPlan {
  create: PendencyToCreate[];
  /** O mesmo problema achado de novo: vira evento "reencontrado", não item novo. */
  reencounter: { id: string; draft: PendencyDraft }[];
  /** Itens abertos cujo problema sumiu: a regra os fecha, com o motivo. */
  close: OpenQueueItemRef[];
}

/**
 * Sincroniza o que uma regra achou com o que já está aberto na fila (função pura;
 * pacote filas-de-atividades, "O que NÃO trazer"):
 * - achado novo abre item, com prazo em dias úteis (calendário ANBIMA) e prioridade do tipo;
 * - achado que já tem item aberto com a mesma chave não abre outro;
 * - item aberto que a regra não achou desta vez é fechado, **só dentro do que a regra
 *   cobre** (`covers`): uma carga do cadastro fecha pendência de cadastro, nunca de ingestão.
 */
export function planPendencySync(
  drafts: PendencyDraft[],
  open: OpenQueueItemRef[],
  options: { today: string; covers: (item: OpenQueueItemRef) => boolean },
): PendencySyncPlan {
  const openByKey = new Map(open.map((item) => [item.dedupeKey, item]));
  const found = new Set<string>();
  const plan: PendencySyncPlan = { create: [], reencounter: [], close: [] };

  for (const draft of drafts) {
    if (found.has(draft.dedupeKey)) continue;
    found.add(draft.dedupeKey);
    const existing = openByKey.get(draft.dedupeKey);
    if (existing) {
      plan.reencounter.push({ id: existing.id, draft });
      continue;
    }
    const sla = PENDENCY_SLA[draft.kind as PendencyKind];
    plan.create.push({
      ...draft,
      priority: sla.priority,
      dueDate: addBusinessDays(options.today, sla.businessDays),
    });
  }

  plan.close = open.filter((item) => !found.has(item.dedupeKey) && options.covers(item));
  return plan;
}
