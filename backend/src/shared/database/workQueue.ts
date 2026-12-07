import type { Prisma, QueueItemStatus, QueuePriority } from '@prisma/client';

/**
 * Escrita na fila de Atividades (`queue_items`) por quem gera trabalho dentro de uma
 * transação própria: a esteira abre e fecha a atividade de cada etapa junto com o registro da
 * etapa, para a fila nunca mentir sobre onde a operação está (pacote esteira-e-comite, regra
 * 17). Promovido a `shared/` porque o módulo da fila e a esteira usam a mesma tabela e um
 * módulo não importa o outro.
 */

type Tx = Prisma.TransactionClient;

const OPEN: QueueItemStatus[] = ['OPEN', 'IN_PROGRESS', 'WAITING'];

const toJson = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value ?? {})) as Prisma.InputJsonValue;

export interface WorkItemDraft {
  origin: string;
  kind: string;
  title: string;
  description: string;
  /** A fila da área; nula quando o item nasce com uma pessoa (`assigneeId`). */
  areaSlug: string | null;
  /**
   * As mesas da atividade, como etiqueta (o slug da mesa na organização). Não é fila. O slug que
   * não é de uma mesa cadastrada é descartado ao abrir o item.
   */
  deskSlugs?: string[];
  /** Quem já é dono do item: nasce em andamento com ela, fora da fila. */
  assigneeId?: string | null;
  priority: QueuePriority;
  /** AAAA-MM-DD; nulo quando o trabalho ainda não tem prazo. */
  dueDate: string | null;
  subjectType: string;
  subjectId: string;
  subjectLabel: string;
  fundId: string | null;
  details: Record<string, unknown>;
  sourceRef: Record<string, unknown>;
  /** Chave do trabalho: não abre outro item igual enquanto o primeiro estiver aberto. */
  dedupeKey: string;
}

/**
 * Das mesas pedidas, as que existem na organização (unidade do tipo `mesa`), sem repetir e na
 * ordem pedida. A etiqueta que não aponta para uma mesa cadastrada não entra: o dashboard por
 * mesa, que virá depois, lê estas etiquetas como chave da organização.
 */
export async function knownDeskSlugs(tx: Tx, slugs: string[]): Promise<string[]> {
  const wanted = [...new Set(slugs)];
  if (wanted.length === 0) return [];
  const found = await tx.orgUnit.findMany({
    where: { kind: 'mesa', slug: { in: wanted } },
    select: { slug: true },
  });
  const known = new Set(found.map((unit) => unit.slug));
  return wanted.filter((slug) => known.has(slug));
}

/**
 * Abre um item (com o evento "criado") e devolve o id; se já houver um aberto com a mesma chave,
 * devolve o dele e nada muda.
 */
export async function openWorkItem(
  tx: Tx,
  draft: WorkItemDraft,
  actorId: string | null,
  now: Date,
): Promise<string> {
  const existing = await tx.queueItem.findUnique({ where: { openDedupeKey: draft.dedupeKey } });
  if (existing) return existing.id;
  const assigneeId = draft.assigneeId ?? null;
  const status: QueueItemStatus = assigneeId ? 'IN_PROGRESS' : 'OPEN';
  const deskSlugs = await knownDeskSlugs(tx, draft.deskSlugs ?? []);
  const created = await tx.queueItem.create({
    data: {
      origin: draft.origin,
      kind: draft.kind,
      title: draft.title,
      description: draft.description,
      areaSlug: draft.areaSlug,
      deskSlugs,
      assigneeId,
      status,
      priority: draft.priority,
      dueDate: draft.dueDate ? new Date(`${draft.dueDate}T00:00:00.000Z`) : null,
      queuedAt: assigneeId ? null : now,
      claimedAt: assigneeId ? now : null,
      subjectType: draft.subjectType,
      subjectId: draft.subjectId,
      subjectLabel: draft.subjectLabel,
      fundId: draft.fundId,
      details: toJson(draft.details),
      sourceRef: toJson(draft.sourceRef),
      dedupeKey: draft.dedupeKey,
      openDedupeKey: draft.dedupeKey,
      createdBy: actorId,
      events: { create: { kind: 'criado', toValue: status, actorId, at: now } },
    },
  });
  return created.id;
}

/**
 * Fecha os itens abertos de um assunto (de uma origem, e opcionalmente só alguns tipos):
 * `RESOLVED` quando o trabalho foi feito, `CANCELED` quando deixou de ser preciso. O item
 * resolvido sem responsável fica com quem fez o trabalho.
 */
export async function closeWorkItems(
  tx: Tx,
  params: {
    origin: string;
    subjectId: string;
    kinds?: string[];
    status: 'RESOLVED' | 'CANCELED';
    comment: string;
    actorId: string | null;
    now: Date;
  },
): Promise<number> {
  const items = await tx.queueItem.findMany({
    where: {
      origin: params.origin,
      subjectId: params.subjectId,
      status: { in: OPEN },
      ...(params.kinds ? { kind: { in: params.kinds } } : {}),
    },
    select: { id: true, status: true, assigneeId: true },
  });
  for (const item of items) {
    await tx.queueItem.update({
      where: { id: item.id },
      data: {
        status: params.status,
        closedAt: params.now,
        openDedupeKey: null,
        ...(params.status === 'RESOLVED' && !item.assigneeId && params.actorId
          ? { assigneeId: params.actorId }
          : {}),
        events: {
          create: {
            kind: params.status === 'RESOLVED' ? 'resolvido' : 'cancelado',
            fromValue: item.status,
            toValue: params.status,
            comment: params.comment,
            actorId: params.actorId,
            at: params.now,
          },
        },
      },
    });
  }
  return items.length;
}

/**
 * Fecha o item aberto de uma chave (um trabalho só, não o assunto inteiro): `RESOLVED` quando foi
 * feito, `CANCELED` quando deixou de ser preciso. Devolve se havia item aberto.
 */
export async function closeWorkItemByKey(
  tx: Tx,
  params: {
    dedupeKey: string;
    status: 'RESOLVED' | 'CANCELED';
    comment: string;
    actorId: string | null;
    now: Date;
  },
): Promise<boolean> {
  const item = await tx.queueItem.findUnique({
    where: { openDedupeKey: params.dedupeKey },
    select: { id: true, status: true },
  });
  if (!item) return false;
  await tx.queueItem.update({
    where: { id: item.id },
    data: {
      status: params.status,
      closedAt: params.now,
      openDedupeKey: null,
      events: {
        create: {
          kind: params.status === 'RESOLVED' ? 'resolvido' : 'cancelado',
          fromValue: item.status,
          toValue: params.status,
          comment: params.comment,
          actorId: params.actorId,
          at: params.now,
        },
      },
    },
  });
  return true;
}

/** O item aberto de um assunto (onde a operação está parada e com quem). */
export async function openWorkItemsOf(tx: Tx, origin: string, subjectIds: string[]) {
  if (subjectIds.length === 0) return [];
  return tx.queueItem.findMany({
    where: { origin, subjectId: { in: subjectIds }, status: { in: OPEN } },
    select: {
      id: true,
      kind: true,
      subjectId: true,
      areaSlug: true,
      status: true,
      dueDate: true,
      queuedAt: true,
      claimedAt: true,
      assignee: { select: { id: true, name: true } },
    },
  });
}
