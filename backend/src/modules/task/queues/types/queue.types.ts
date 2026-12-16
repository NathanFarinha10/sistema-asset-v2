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
  /** A oportunidade de fundo entregue a uma fila: quem puxa passa a responder por ela. */
  'oportunidade',
  /** A tarefa de captação de Relações com Investidores, com responsável e prazo. */
  'relacionamento',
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

/**
 * O que fica registrado em cada mudança. O evento `mesas_alteradas` deixou de ser criado em
 * 09/12/2026 (a mesa saiu do sistema); os já gravados continuam sendo lidos como texto.
 */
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
  /** Um documento foi anexado à tarefa (o nome do arquivo vai em `toValue`). */
  'documento_anexado',
  /** Um documento foi retirado da tarefa, com motivo (o nome do arquivo vai em `fromValue`). */
  'documento_retirado',
  /** Uma regra de lembrete foi criada na tarefa (o texto da regra vai em `toValue`). */
  'lembrete_criado',
  /** A regra de lembrete foi cancelada (o texto da regra vai em `fromValue`). */
  'lembrete_cancelado',
  'atribuido',
  'comentario',
] as const;
export type QueueEventKind = (typeof QUEUE_EVENT_KINDS)[number];

/**
 * Os documentos anexados a uma tarefa (27/11/2026): PDF, imagem, Word, Excel, PowerPoint, CSV e
 * texto, até 20 MB cada. O formato se confere pela extensão (no envio) e pelo tipo do arquivo.
 */
export const QUEUE_DOCUMENT_EXTENSIONS = [
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.ppt',
  '.pptx',
  '.csv',
  '.txt',
];
export const QUEUE_DOCUMENT_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/csv',
  'text/plain',
  // Alguns navegadores mandam o CSV e o Excel antigo com estes tipos.
  'application/csv',
  'application/vnd.ms-excel.sheet.macroenabled.12',
];
export const QUEUE_DOCUMENT_MAX_BYTES = 20 * 1024 * 1024;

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
