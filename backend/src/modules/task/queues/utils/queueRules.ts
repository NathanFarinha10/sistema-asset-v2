import { addBusinessDays, isOverdue } from '@shared/domain/calendar';

import {
  OPEN_STATUSES,
  PRIORITY_ORDER,
  QUEUE_MANAGER_PERMISSIONS,
  type QueueEventKind,
  type QueueOrigin,
  type QueuePriority,
  type QueueStatus,
} from '../types/queue.types';

/**
 * Regras puras da fila (pacote filas-de-atividades, regras 1 a 9 e 15). Sem banco: é o que
 * os testes cobrem. Portadas de `tarefas-helpers` do sistema anterior, com a máquina de
 * estados e o evento por mudança que lá não existiam.
 */

export interface QueueItemState {
  origin: QueueOrigin;
  status: QueueStatus;
  areaSlug: string | null;
  /** As mesas da atividade, como etiqueta (não é fila). */
  deskSlugs: readonly string[];
  assigneeId: string | null;
  priority: QueuePriority;
  /** Prazo, `AAAA-MM-DD`. */
  dueDate: string | null;
  queuedAt: Date | null;
  claimedAt: Date | null;
  createdAt: Date;
  createdBy: string | null;
}

export interface QueueActor {
  userId: string;
  permissions: readonly string[];
  /** Áreas de que a pessoa faz parte hoje. */
  areas: readonly string[];
}

const DAY = 86_400_000;

export const isManager = (actor: Pick<QueueActor, 'permissions'>): boolean =>
  actor.permissions.some((permission) => QUEUE_MANAGER_PERMISSIONS.includes(permission));

export const isOpen = (item: Pick<QueueItemState, 'status'>): boolean =>
  OPEN_STATUSES.includes(item.status);

/**
 * Para onde vai a atividade que uma pessoa cria (as três atribuições da tela, 27/11/2026):
 * - **para mim**: fica com quem cria (com ou sem fila de área);
 * - **fila**: vai para a fila de uma área, sem responsável;
 * - **usuário**: vai direto para um usuário escolhido, sem fila.
 * O usuário escolhido não se mistura com a fila nem com "para mim": ou é de uma pessoa, ou é da
 * fila. Devolve a recusa com código estável, ou nulo quando o destino vale.
 */
export function taskDestinationProblem(input: {
  areaSlug: string | null;
  mine: boolean;
  assigneeId: string | null;
}): { code: string; message: string } | null {
  if (input.assigneeId) {
    if (input.areaSlug || input.mine) {
      return {
        code: 'ATRIBUICAO_AMBIGUA',
        message: 'Atribua a um usuário ou coloque na fila de uma área, não os dois.',
      };
    }
    return null;
  }
  if (!input.areaSlug && !input.mine) {
    return {
      code: 'TAREFA_SEM_DONO',
      message: 'Escolha uma área, um usuário ou fique com a tarefa.',
    };
  }
  return null;
}

/**
 * Quem anexa e quem retira documento de uma tarefa (27/11/2026): quem está com ela, quem a criou
 * (tarefa de pessoa), quem é da área, a gestão e o administrador. Vale em tarefa aberta ou
 * fechada: o comprovante chega depois da conclusão. Quem anexou o documento também o retira.
 */
export function canManageDocuments(
  item: Pick<QueueItemState, 'origin' | 'areaSlug' | 'assigneeId' | 'createdBy'>,
  actor: QueueActor,
): boolean {
  const creator = item.origin === 'pessoa' && item.createdBy === actor.userId;
  return (
    isManager(actor) ||
    item.assigneeId === actor.userId ||
    creator ||
    canClaim(actor, item.areaSlug)
  );
}

export function canWithdrawDocument(
  item: Pick<QueueItemState, 'origin' | 'areaSlug' | 'assigneeId' | 'createdBy'>,
  actor: QueueActor,
  uploadedBy: string | null,
): boolean {
  return canManageDocuments(item, actor) || (uploadedBy !== null && uploadedBy === actor.userId);
}

/** Na fila: aberto, com área, sem responsável (regra 1). */
export const isInQueue = (item: Pick<QueueItemState, 'status' | 'areaSlug' | 'assigneeId'>) =>
  !!item.areaSlug && !item.assigneeId && isOpen(item);

/** Puxa quem é da área; gestão e administrador puxam de qualquer fila (regra 4). */
export function canClaim(actor: QueueActor, area: string | null): boolean {
  if (!area) return false;
  return isManager(actor) || actor.areas.includes(area);
}

/**
 * Os marcos da fila depois de uma mudança de área ou responsável (regra 7).
 * - Sem área, não há fila: os dois somem.
 * - Na fila: `queuedAt` continua se já estava na fila da mesma área; senão, agora.
 * - Com responsável: `claimedAt` é quando essa pessoa pegou; trocar de pessoa reinicia.
 */
export function queueMilestones(
  before: Pick<QueueItemState, 'areaSlug' | 'assigneeId' | 'queuedAt' | 'claimedAt'> | null,
  after: { areaSlug: string | null; assigneeId: string | null },
  now: Date,
): { queuedAt: Date | null; claimedAt: Date | null } {
  if (!after.areaSlug) return { queuedAt: null, claimedAt: null };
  const sameArea = !!before && before.areaSlug === after.areaSlug;
  if (!after.assigneeId) {
    const alreadyQueued = sameArea && !before.assigneeId && !!before.queuedAt;
    return { queuedAt: alreadyQueued ? before.queuedAt : now, claimedAt: null };
  }
  const samePerson = sameArea && before.assigneeId === after.assigneeId && !!before.claimedAt;
  return {
    queuedAt: sameArea ? (before.queuedAt ?? now) : now,
    claimedAt: samePerson ? before.claimedAt : now,
  };
}

export type DueBucket = 'atrasado' | 'hoje' | 'proximos_dias' | 'depois' | 'sem_prazo';

/** Quantos dias úteis à frente ainda contam como "próximos dias" no quadro de Minhas tarefas. */
export const NEAR_BUSINESS_DAYS = 5;

/** A faixa do prazo para o quadro: a tela agrupa pelo que a API diz, sem comparar datas. */
export function dueBucket(dueDate: string | null, today: string): DueBucket {
  if (!dueDate) return 'sem_prazo';
  if (dueDate < today) return 'atrasado';
  if (dueDate === today) return 'hoje';
  return dueDate <= addBusinessDays(today, NEAR_BUSINESS_DAYS) ? 'proximos_dias' : 'depois';
}

/** Dias inteiros desde um instante: a espera na fila, nunca negativa. */
export function daysSince(instant: Date | null, now: Date): number | null {
  if (!instant) return null;
  return Math.max(0, Math.floor((now.getTime() - instant.getTime()) / DAY));
}

/** Prioridade, depois prazo (sem prazo por último), depois quem chegou primeiro (regra 8). */
export function orderQueue<
  T extends Pick<QueueItemState, 'priority' | 'dueDate' | 'queuedAt' | 'createdAt'>,
>(items: T[]): T[] {
  const arrival = (item: T) => (item.queuedAt ?? item.createdAt).getTime();
  return [...items].sort(
    (a, b) =>
      PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] ||
      (a.dueDate ?? '9999-99-99').localeCompare(b.dueDate ?? '9999-99-99') ||
      arrival(a) - arrival(b),
  );
}

export interface QueueSummary<T> {
  area: string;
  inQueue: T[];
  withSomeone: T[];
  overdue: number;
  maxWaitDays: number | null;
  avgWaitDays: number | null;
}

/** Uma linha por área, mesmo vazia: fila zerada também é informação (regra 9). */
export function queueSummary<T extends QueueItemState>(
  items: T[],
  areas: readonly string[],
  now: Date,
): QueueSummary<T>[] {
  return areas.map((area) => {
    const ofArea = items.filter((item) => item.areaSlug === area && isOpen(item));
    const inQueue = orderQueue(ofArea.filter((item) => !item.assigneeId));
    const withSomeone = orderQueue(ofArea.filter((item) => !!item.assigneeId));
    const waits = inQueue.map((item) => daysSince(item.queuedAt ?? item.createdAt, now) ?? 0);
    return {
      area,
      inQueue,
      withSomeone,
      overdue: ofArea.filter((item) => isOverdue(item.dueDate, now)).length,
      maxWaitDays: waits.length ? Math.max(...waits) : null,
      avgWaitDays: waits.length ? waits.reduce((s, d) => s + d, 0) / waits.length : null,
    };
  });
}

/* ------------------------------ máquina de estados ------------------------------ */

export type QueueAction =
  | { type: 'claim' }
  | { type: 'release'; comment?: string }
  | { type: 'wait'; comment: string }
  | { type: 'resume' }
  | { type: 'resolve'; comment?: string }
  | { type: 'cancel'; comment: string }
  | { type: 'reopen'; comment: string }
  | { type: 'move'; areaSlug: string; comment?: string }
  /** Troca as etiquetas de mesa (a lista inteira); vazia tira todas. */
  | { type: 'tag'; deskSlugs: readonly string[]; comment?: string }
  /** Delegar a uma pessoa; `targetAreas` são as áreas dela hoje. */
  | { type: 'assign'; assigneeId: string; targetAreas: readonly string[]; comment?: string }
  | { type: 'comment'; comment: string };

export type QueuePatch = Partial<
  Pick<QueueItemState, 'status' | 'areaSlug' | 'assigneeId' | 'queuedAt' | 'claimedAt'>
> & { closedAt?: Date | null; deskSlugs?: string[] };

export interface QueueEventDraft {
  kind: QueueEventKind;
  fromValue: string | null;
  toValue: string | null;
  comment: string | null;
  actorId: string | null;
}

export type QueueActionResult =
  | { ok: true; patch: QueuePatch; event: QueueEventDraft }
  | { ok: false; code: string; message: string };

const refuse = (code: string, message: string): QueueActionResult => ({ ok: false, code, message });

/**
 * Aplica uma ação de pessoa a um item (função pura): devolve a mudança e o evento, ou a
 * recusa com código estável. Puxar só vale para item aberto e sem responsável; o repository
 * grava com a mesma condição, para a puxada simultânea virar conflito (regra 5).
 */
export function applyAction(
  item: QueueItemState,
  action: QueueAction,
  actor: QueueActor,
  now: Date,
): QueueActionResult {
  const manager = isManager(actor);
  const isAssignee = item.assigneeId === actor.userId;
  const event = (
    kind: QueueEventKind,
    fromValue: string | null,
    toValue: string | null,
    comment?: string,
  ): QueueEventDraft => ({
    kind,
    fromValue,
    toValue,
    comment: comment?.trim() || null,
    actorId: actor.userId,
  });

  if (
    item.origin === 'esteira' &&
    (action.type === 'resolve' || action.type === 'cancel' || action.type === 'move')
  ) {
    return refuse(
      'ITEM_DA_ESTEIRA',
      'A atividade da esteira só anda pelo registro da etapa; puxar e devolver continuam valendo.',
    );
  }

  if (
    item.origin === 'agenda' &&
    (action.type === 'resolve' || action.type === 'cancel' || action.type === 'move')
  ) {
    return refuse(
      'ITEM_DA_AGENDA',
      'A atividade da agenda só anda pela obrigação: cumpra ou cancele a ocorrência na Agenda.',
    );
  }

  if (
    item.origin === 'estruturacao' &&
    (action.type === 'resolve' || action.type === 'cancel' || action.type === 'move')
  ) {
    return refuse(
      'ITEM_DA_ESTRUTURACAO',
      'A atividade da estruturação só anda pelo checklist do fundo: conclua-a lá, em Oportunidades.',
    );
  }

  if (
    item.origin === 'oportunidade' &&
    (action.type === 'resolve' || action.type === 'cancel' || action.type === 'move')
  ) {
    return refuse(
      'ITEM_DA_OPORTUNIDADE',
      'A atividade da oportunidade só anda pelo funil: mude a etapa em Oportunidades. Puxar e devolver continuam valendo.',
    );
  }

  if (
    item.origin === 'relacionamento' &&
    (action.type === 'resolve' || action.type === 'cancel' || action.type === 'move')
  ) {
    return refuse(
      'ITEM_DO_RELACIONAMENTO',
      'A tarefa de relacionamento só anda pelo quadro de tarefas: conclua-a em Oportunidades › Relações com Investidores.',
    );
  }

  switch (action.type) {
    case 'claim': {
      if (item.status !== 'OPEN') return refuse('ITEM_FECHADO', 'O item não está aberto.');
      if (item.assigneeId) return refuse('ITEM_JA_PUXADO', 'Alguém já puxou este item.');
      if (!canClaim(actor, item.areaSlug)) {
        return refuse('FORA_DA_AREA', 'Só quem é da área, a gestão ou o administrador puxa.');
      }
      const after = { areaSlug: item.areaSlug, assigneeId: actor.userId };
      return {
        ok: true,
        patch: { ...after, ...queueMilestones(item, after, now), status: 'IN_PROGRESS' },
        event: event('puxado', null, actor.userId),
      };
    }
    case 'release': {
      if (!item.assigneeId || !isOpen(item)) {
        return refuse('ITEM_SEM_RESPONSAVEL', 'O item não está com ninguém.');
      }
      if (!isAssignee && !manager) {
        return refuse(
          'NAO_E_RESPONSAVEL',
          'Devolve quem está com o item, a gestão ou o administrador.',
        );
      }
      const after = { areaSlug: item.areaSlug, assigneeId: null };
      return {
        ok: true,
        patch: { ...after, ...queueMilestones(item, after, now), status: 'OPEN' },
        event: event('devolvido', item.assigneeId, null, action.comment),
      };
    }
    case 'wait':
    case 'resume': {
      const from: QueueStatus = action.type === 'wait' ? 'IN_PROGRESS' : 'WAITING';
      const to: QueueStatus = action.type === 'wait' ? 'WAITING' : 'IN_PROGRESS';
      if (item.status !== from)
        return refuse('TRANSICAO_INVALIDA', 'O item não está nessa situação.');
      if (!isAssignee && !manager) {
        return refuse('NAO_E_RESPONSAVEL', 'Só quem está com o item muda a situação dele.');
      }
      if (action.type === 'wait' && !action.comment.trim()) {
        return refuse('COMENTARIO_OBRIGATORIO', 'Diga quem ou o que se está aguardando.');
      }
      return {
        ok: true,
        patch: { status: to },
        event: event(
          action.type === 'wait' ? 'aguardando' : 'retomado',
          from,
          to,
          action.type === 'wait' ? action.comment : undefined,
        ),
      };
    }
    case 'resolve': {
      if (item.status !== 'IN_PROGRESS' && item.status !== 'WAITING') {
        return refuse('TRANSICAO_INVALIDA', 'Puxe o item antes de resolvê-lo.');
      }
      if (!isAssignee && !manager) {
        return refuse(
          'NAO_E_RESPONSAVEL',
          'Resolve quem está com o item, a gestão ou o administrador.',
        );
      }
      return {
        ok: true,
        patch: { status: 'RESOLVED', closedAt: now },
        event: event('resolvido', item.status, 'RESOLVED', action.comment),
      };
    }
    case 'cancel': {
      if (!isOpen(item)) return refuse('ITEM_FECHADO', 'O item já está fechado.');
      const creator = item.origin === 'pessoa' && item.createdBy === actor.userId;
      if (!manager && !creator) {
        return refuse('SEM_PERMISSAO', 'Cancela quem criou o item, a gestão ou o administrador.');
      }
      if (!action.comment.trim()) {
        return refuse('COMENTARIO_OBRIGATORIO', 'Diga por que o item está sendo cancelado.');
      }
      return {
        ok: true,
        patch: { status: 'CANCELED', closedAt: now },
        event: event('cancelado', item.status, 'CANCELED', action.comment),
      };
    }
    case 'reopen': {
      if (isOpen(item)) return refuse('ITEM_ABERTO', 'O item já está aberto.');
      if (!manager) return refuse('SEM_PERMISSAO', 'Reabre a gestão ou o administrador.');
      if (!action.comment.trim()) {
        return refuse('COMENTARIO_OBRIGATORIO', 'Diga por que o item está sendo reaberto.');
      }
      const after = { areaSlug: item.areaSlug, assigneeId: null };
      return {
        ok: true,
        patch: { ...after, ...queueMilestones(null, after, now), status: 'OPEN', closedAt: null },
        event: event('reaberto', item.status, 'OPEN', action.comment),
      };
    }
    case 'move': {
      if (!isOpen(item)) return refuse('ITEM_FECHADO', 'O item já está fechado.');
      if (!isAssignee && !manager) {
        return refuse(
          'NAO_E_RESPONSAVEL',
          'Muda de área quem está com o item, a gestão ou o administrador.',
        );
      }
      if (action.areaSlug === item.areaSlug)
        return refuse('MESMA_AREA', 'O item já está nessa área.');
      const after = { areaSlug: action.areaSlug, assigneeId: null };
      return {
        ok: true,
        patch: { ...after, ...queueMilestones(item, after, now), status: 'OPEN' },
        event: event('area_alterada', item.areaSlug, action.areaSlug, action.comment),
      };
    }
    case 'tag': {
      if (!isOpen(item)) return refuse('ITEM_FECHADO', 'O item já está fechado.');
      const creator = item.origin === 'pessoa' && item.createdBy === actor.userId;
      if (!manager && !isAssignee && !creator && !canClaim(actor, item.areaSlug)) {
        return refuse(
          'SEM_PERMISSAO',
          'Etiqueta quem está com o item, quem o criou, quem é da área, a gestão ou o administrador.',
        );
      }
      const wanted = [...new Set(action.deskSlugs)];
      const unchanged =
        wanted.length === item.deskSlugs.length &&
        wanted.every((slug) => item.deskSlugs.includes(slug));
      if (unchanged) return refuse('SEM_MUDANCA', 'O item já tem essas etiquetas de mesa.');
      return {
        ok: true,
        patch: { deskSlugs: wanted },
        event: event(
          'mesas_alteradas',
          item.deskSlugs.join(',') || null,
          wanted.join(',') || null,
          action.comment,
        ),
      };
    }
    case 'assign': {
      if (!isOpen(item)) return refuse('ITEM_FECHADO', 'O item já está fechado.');
      const creator = item.origin === 'pessoa' && item.createdBy === actor.userId;
      const holds = isAssignee || (!item.assigneeId && creator);
      // Da fila da área, delega quem poderia puxar; com alguém, quem está com o item.
      const fromQueue = !item.assigneeId && canClaim(actor, item.areaSlug);
      if (!manager && !holds && !fromQueue) {
        return refuse(
          'NAO_E_RESPONSAVEL',
          'Delega quem está com o item, quem o criou, a gestão ou o administrador.',
        );
      }
      if (action.assigneeId === item.assigneeId) {
        return refuse('MESMA_PESSOA', 'O item já está com essa pessoa.');
      }
      if (item.areaSlug && !manager && !action.targetAreas.includes(item.areaSlug)) {
        return refuse(
          'FORA_DA_AREA',
          'Só a gestão ou o administrador delega a alguém de fora da área do item.',
        );
      }
      const after = { areaSlug: item.areaSlug, assigneeId: action.assigneeId };
      return {
        ok: true,
        patch: {
          ...after,
          ...queueMilestones(item, after, now),
          // Sem área não há marcos de fila, mas a pessoa pegou agora.
          ...(item.areaSlug ? {} : { claimedAt: now }),
          status: item.status === 'WAITING' ? 'WAITING' : 'IN_PROGRESS',
        },
        event: event('atribuido', item.assigneeId, action.assigneeId, action.comment),
      };
    }
    case 'comment': {
      if (!action.comment.trim()) return refuse('COMENTARIO_OBRIGATORIO', 'Escreva o comentário.');
      return { ok: true, patch: {}, event: event('comentario', null, null, action.comment) };
    }
  }
}
