import { PENDENCY_KINDS, type PendencyKind } from './dataPendency.types';

/**
 * O item de fila (pacote filas-de-atividades). Diferente do sistema anterior, ele tem:
 * - **origem tipada**: pessoa, esteira, ingestão, cadastro ou reconciliação, com a
 *   referência ao que o gerou;
 * - **máquina de estados** com transições por papel;
 * - **um evento por mudança**: quem, quando, de, para e comentário.
 */

export const QUEUE_ORIGINS = [
  'pessoa',
  'esteira',
  'ingestao',
  'cadastro',
  'reconciliacao',
  'agenda',
  'solicitacao',
  /** Atividade do checklist de um fundo em estruturação, com responsável e prazo. */
  'estruturacao',
] as const;
export type QueueOrigin = (typeof QUEUE_ORIGINS)[number];

/** Situação (no banco, o enum `QueueItemStatus`). */
export const QUEUE_STATUSES = ['OPEN', 'IN_PROGRESS', 'WAITING', 'RESOLVED', 'CANCELED'] as const;
export type QueueStatus = (typeof QUEUE_STATUSES)[number];

export const QUEUE_STATUS_LABELS: Record<QueueStatus, string> = {
  OPEN: 'aberto',
  IN_PROGRESS: 'em_andamento',
  WAITING: 'aguardando_terceiro',
  RESOLVED: 'resolvido',
  CANCELED: 'cancelado',
};

export const OPEN_STATUSES: readonly QueueStatus[] = ['OPEN', 'IN_PROGRESS', 'WAITING'];

export const QUEUE_PRIORITIES = ['URGENT', 'HIGH', 'MEDIUM', 'LOW'] as const;
export type QueuePriority = (typeof QUEUE_PRIORITIES)[number];

export const PRIORITY_LABELS: Record<QueuePriority, string> = {
  URGENT: 'urgente',
  HIGH: 'alta',
  MEDIUM: 'media',
  LOW: 'baixa',
};

/** Ordem da fila: urgente primeiro. */
export const PRIORITY_ORDER: Record<QueuePriority, number> = {
  URGENT: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
};

/** O que fica registrado em cada mudança. */
export const QUEUE_EVENT_KINDS = [
  'criado',
  'reencontrado',
  'puxado',
  'devolvido',
  'aguardando',
  'retomado',
  'resolvido',
  'cancelado',
  'reaberto',
  'area_alterada',
  /** As etiquetas de mesa mudaram (a mesa não é fila). */
  'mesas_alteradas',
  'atribuido',
  'comentario',
] as const;
export type QueueEventKind = (typeof QUEUE_EVENT_KINDS)[number];

/** Papéis que redistribuem (puxam e devolvem em qualquer fila, reabrem, cancelam). */
export const QUEUE_MANAGER_PERMISSIONS = ['Administrador', 'Diretor de gestão'];

/**
 * Prazo e prioridade de cada pendência, em dias úteis (calendário ANBIMA).
 *
 * Confirmado pelo usuário em 04/11/2026: o sistema anterior não tinha SLA para pendências
 * (elas eram calculadas na leitura, sem dono nem prazo).
 */
export const PENDENCY_SLA: Record<PendencyKind, { businessDays: number; priority: QueuePriority }> =
  {
    ...(Object.fromEntries(
      (Object.keys(PENDENCY_KINDS) as PendencyKind[]).map((kind) => [
        kind,
        { businessDays: 5, priority: 'MEDIUM' },
      ]),
    ) as Record<PendencyKind, { businessDays: number; priority: QueuePriority }>),
    arquivo_recusado: { businessDays: 1, priority: 'HIGH' },
    leitura_com_erro: { businessDays: 1, priority: 'HIGH' },
    fundo_sem_cadastro: { businessDays: 2, priority: 'HIGH' },
    classe_nao_casada: { businessDays: 2, priority: 'HIGH' },
    linha_sem_par: { businessDays: 3, priority: 'MEDIUM' },
    linha_em_conflito: { businessDays: 3, priority: 'MEDIUM' },
    leiaute_a_atualizar: { businessDays: 5, priority: 'LOW' },
  };
