import { Prisma, type QueueItemStatus, type QueuePriority } from '@prisma/client';

import { prisma } from '@shared/database/prisma';

import type { QueueEventDraft, QueuePatch } from '../utils/queueRules';
import type { OpenQueueItemRef, PendencySyncPlan } from '../utils/syncPlan';

const toJson = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value ?? {})) as Prisma.InputJsonValue;

const day = (iso: string): Date => new Date(`${iso}T00:00:00.000Z`);

const OPEN: QueueItemStatus[] = ['OPEN', 'IN_PROGRESS', 'WAITING'];

const itemInclude = {
  assignee: { select: { id: true, name: true } },
  fund: { select: { id: true, cnpj: true } },
  recurrence: { select: { id: true, rule: true, startsOn: true, endsOn: true, stoppedAt: true } },
  /** Quantos documentos vigentes (não retirados) a tarefa tem, para a lista. */
  _count: { select: { documents: { where: { withdrawnAt: null } } } },
} satisfies Prisma.QueueItemInclude;

export type QueueItemRow = Prisma.QueueItemGetPayload<{ include: typeof itemInclude }>;

/** Os itens abertos de uma origem, com a chave de duplicidade. */
export async function openItemsOf(origin: string): Promise<OpenQueueItemRef[]> {
  const rows = await prisma.queueItem.findMany({
    where: { origin, status: { in: OPEN }, dedupeKey: { not: null } },
    select: { id: true, kind: true, dedupeKey: true },
  });
  return rows.map((row) => ({ id: row.id, kind: row.kind, dedupeKey: row.dedupeKey ?? '' }));
}

/**
 * Aplica a sincronização de uma regra numa transação: abre os itens novos (com o evento
 * "criado"), atualiza o detalhe dos reencontrados e fecha os que sumiram (evento
 * "resolvido", sem autor: quem fechou foi a regra).
 */
export async function applySync(params: {
  origin: string;
  plan: PendencySyncPlan;
  titleOf: (kind: string) => string;
  sourceRef: Record<string, unknown>;
  now: Date;
}) {
  const { origin, plan, now } = params;
  return prisma.$transaction(
    async (tx) => {
      for (const draft of plan.create) {
        await tx.queueItem.create({
          data: {
            origin,
            kind: draft.kind,
            title: params.titleOf(draft.kind),
            areaSlug: draft.area,
            status: 'OPEN',
            priority: draft.priority as QueuePriority,
            dueDate: day(draft.dueDate),
            queuedAt: now,
            subjectType: draft.subjectType,
            subjectId: draft.subjectId,
            subjectLabel: draft.subjectLabel,
            fundId: draft.fundId,
            details: toJson(draft.details),
            sourceRef: toJson({ ...params.sourceRef, regra: draft.origin }),
            dedupeKey: draft.dedupeKey,
            openDedupeKey: draft.dedupeKey,
            events: {
              create: { kind: 'criado', toValue: 'OPEN', comment: draft.origin, at: now },
            },
          },
        });
      }
      for (const { id, draft } of plan.reencounter) {
        await tx.queueItem.update({
          where: { id },
          data: {
            details: toJson(draft.details),
            subjectId: draft.subjectId,
            subjectLabel: draft.subjectLabel,
            fundId: draft.fundId,
          },
        });
      }
      for (const item of plan.close) {
        await tx.queueItem.update({
          where: { id: item.id },
          data: {
            status: 'RESOLVED',
            closedAt: now,
            openDedupeKey: null,
            events: {
              create: {
                kind: 'resolvido',
                toValue: 'RESOLVED',
                comment: 'O problema não aparece mais na regra que abriu o item.',
                at: now,
              },
            },
          },
        });
      }
      return {
        created: plan.create.length,
        reencountered: plan.reencounter.length,
        closed: plan.close.length,
      };
    },
    { timeout: 60_000 },
  );
}

export interface ItemFilter {
  areaSlug?: string;
  statuses?: QueueItemStatus[];
  assigneeId?: string | null;
  origins?: string[];
  excludeOrigins?: string[];
  kind?: string;
  fundId?: string;
}

export const ITEM_LIST_LIMIT = 1000;

export async function listItems(filter: ItemFilter) {
  return prisma.queueItem.findMany({
    where: {
      ...(filter.areaSlug ? { areaSlug: filter.areaSlug } : {}),
      ...(filter.statuses ? { status: { in: filter.statuses } } : {}),
      ...(filter.assigneeId !== undefined ? { assigneeId: filter.assigneeId } : {}),
      ...(filter.origins || filter.excludeOrigins
        ? {
            origin: {
              ...(filter.origins ? { in: filter.origins } : {}),
              ...(filter.excludeOrigins ? { notIn: filter.excludeOrigins } : {}),
            },
          }
        : {}),
      ...(filter.kind ? { kind: filter.kind } : {}),
      ...(filter.fundId ? { fundId: filter.fundId } : {}),
    },
    include: itemInclude,
    orderBy: { createdAt: 'desc' },
    take: ITEM_LIST_LIMIT,
  });
}

/** Os itens abertos de todas as áreas, para o resumo das filas. */
export async function openItemsForSummary() {
  return prisma.queueItem.findMany({ where: { status: { in: OPEN } }, include: itemInclude });
}

export async function findItem(id: string) {
  return prisma.queueItem.findUnique({
    where: { id },
    include: {
      ...itemInclude,
      events: { orderBy: { at: 'asc' }, include: { actor: { select: { id: true, name: true } } } },
      // Os documentos, do mais antigo ao mais novo; o retirado continua na lista, marcado.
      documents: { orderBy: { createdAt: 'asc' } },
    },
  });
}
export type QueueItemDetailRow = NonNullable<Awaited<ReturnType<typeof findItem>>>;

export interface ItemDraft {
  origin: string;
  kind: string;
  title: string;
  description: string | null;
  areaSlug: string | null;
  /** As mesas da atividade, como etiqueta (já validadas). */
  deskSlugs: string[];
  assigneeId: string | null;
  priority: QueuePriority;
  dueDate: string | null;
  fundId: string | null;
  createdBy: string | null;
  queuedAt: Date | null;
  claimedAt: Date | null;
}

const itemData = (data: ItemDraft, recurrenceId: string | null, note: string | null) => ({
  ...data,
  dueDate: data.dueDate ? day(data.dueDate) : null,
  status: (data.assigneeId ? 'IN_PROGRESS' : 'OPEN') as QueueItemStatus,
  details: {},
  recurrenceId,
  events: {
    create: {
      kind: 'criado',
      toValue: data.assigneeId ? 'IN_PROGRESS' : 'OPEN',
      actorId: data.createdBy,
      comment: note ?? (data.areaSlug ? `Na fila de ${data.areaSlug}` : null),
    },
  },
});

/**
 * Cria a atividade de pessoa. Com recorrência, a regra é gravada junto (na mesma transação) e
 * a atividade nasce como a primeira ocorrência.
 */
export async function createItem(
  data: ItemDraft,
  recurrence: { rule: unknown; startsOn: string; endsOn: string | null } | null,
) {
  return prisma.$transaction(async (tx) => {
    const created = recurrence
      ? await tx.taskRecurrence.create({
          data: {
            title: data.title,
            description: data.description,
            areaSlug: data.areaSlug,
            deskSlugs: data.deskSlugs,
            assigneeId: data.assigneeId,
            priority: data.priority,
            fundId: data.fundId,
            rule: toJson(recurrence.rule),
            startsOn: day(recurrence.startsOn),
            endsOn: recurrence.endsOn ? day(recurrence.endsOn) : null,
            createdBy: data.createdBy,
          },
          select: { id: true },
        })
      : null;
    return tx.queueItem.create({
      data: itemData(data, created?.id ?? null, null),
      include: itemInclude,
    });
  });
}

/** A recorrência com quem a criou, para encerrar. */
export async function findRecurrence(id: string) {
  return prisma.taskRecurrence.findUnique({ where: { id } });
}

export async function stopRecurrence(id: string, by: string | null, now: Date) {
  await prisma.taskRecurrence.update({ where: { id }, data: { stoppedAt: now, stoppedBy: by } });
}

/** As pessoas ativas, com as áreas de hoje (para delegar). */
export async function people() {
  const rows = await prisma.user.findMany({
    where: { status: { name: 'ACTIVE' } },
    select: {
      id: true,
      name: true,
      areas: { where: { leftAt: null }, select: { areaSlug: true } },
    },
    orderBy: { name: 'asc' },
  });
  return rows.map((r) => ({ id: r.id, name: r.name, areas: r.areas.map((a) => a.areaSlug) }));
}
/**
 * Grava a mudança só se o item ainda está como foi lido (situação e responsável): a segunda
 * puxada simultânea, ou qualquer ação sobre um item que mudou no meio, não grava (regra 5).
 * Devolve `conflito` nesse caso, e `duplicado` quando reabrir esbarra num item aberto para o
 * mesmo problema.
 */
export async function updateGuarded(params: {
  id: string;
  expected: { status: QueueItemStatus; assigneeId: string | null };
  patch: QueuePatch;
  event: QueueEventDraft;
  dedupeKey: string | null;
  /** A próxima ocorrência de uma tarefa recorrente, aberta junto com a conclusão desta. */
  followUp?: { draft: ItemDraft; recurrenceId: string; note: string };
}): Promise<'ok' | 'conflito' | 'duplicado'> {
  const { patch } = params;
  const closing = patch.status === 'RESOLVED' || patch.status === 'CANCELED';
  const reopening = patch.status === 'OPEN' && patch.closedAt === null;
  try {
    return await prisma.$transaction(async (tx) => {
      const updated = await tx.queueItem.updateMany({
        where: {
          id: params.id,
          status: params.expected.status,
          assigneeId: params.expected.assigneeId,
        },
        data: {
          ...patch,
          ...(closing ? { openDedupeKey: null } : {}),
          ...(reopening && params.dedupeKey ? { openDedupeKey: params.dedupeKey } : {}),
        },
      });
      if (updated.count === 0) return 'conflito' as const;
      await tx.queueItemEvent.create({ data: { itemId: params.id, ...params.event } });
      if (params.followUp?.draft.dueDate) {
        const { draft, recurrenceId, note } = params.followUp;
        // Resolver, reabrir e resolver de novo não abre a mesma ocorrência duas vezes.
        const exists = await tx.queueItem.count({
          where: { recurrenceId, dueDate: day(params.followUp.draft.dueDate) },
        });
        if (exists === 0) await tx.queueItem.create({ data: itemData(draft, recurrenceId, note) });
      }
      return 'ok' as const;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return 'duplicado';
    }
    throw error;
  }
}

/**
 * As mesas da organização (unidade do tipo `mesa`), com o nome de hoje, para a etiqueta: o slug
 * é a chave, e o nome vem da vigência atual.
 */
export async function deskCatalog(): Promise<{ slug: string; name: string }[]> {
  const units = await prisma.orgUnit.findMany({
    where: { kind: 'mesa' },
    select: {
      slug: true,
      versions: {
        where: { knownTo: null, validTo: null },
        orderBy: { validFrom: 'desc' },
        take: 1,
        select: { name: true },
      },
    },
  });
  return units
    .map((unit) => ({ slug: unit.slug, name: unit.versions[0]?.name ?? unit.slug }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

/** Das mesas pedidas, as que existem na organização. */
export async function knownDeskSlugs(slugs: string[]): Promise<string[]> {
  if (slugs.length === 0) return [];
  const found = await prisma.orgUnit.findMany({
    where: { kind: 'mesa', slug: { in: slugs } },
    select: { slug: true },
  });
  const known = new Set(found.map((unit) => unit.slug));
  return slugs.filter((slug) => known.has(slug));
}

/** Os nomes de quem enviou ou retirou documento, pelo id. */
export async function userNames(ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const rows = await prisma.user.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true },
  });
  return new Map(rows.map((row) => [row.id, row.name]));
}

/**
 * Guarda o documento da tarefa e o evento "documento anexado" na mesma transação: o histórico do
 * item nunca diz uma coisa e o arquivo outra.
 */
export async function createDocument(params: {
  itemId: string;
  fileName: string;
  fileSha256: string;
  fileSize: number;
  fileType: string;
  createdBy: string | null;
  now: Date;
}): Promise<string> {
  return prisma.$transaction(async (tx) => {
    const created = await tx.queueItemDocument.create({
      data: {
        itemId: params.itemId,
        fileName: params.fileName,
        fileSha256: params.fileSha256,
        fileSize: params.fileSize,
        fileType: params.fileType,
        createdBy: params.createdBy,
        createdAt: params.now,
      },
      select: { id: true },
    });
    await tx.queueItemEvent.create({
      data: {
        itemId: params.itemId,
        kind: 'documento_anexado',
        toValue: params.fileName,
        actorId: params.createdBy,
        at: params.now,
      },
    });
    return created.id;
  });
}

/** O documento com a tarefa a que pertence (a regra de quem pode olha a tarefa). */
export async function findDocument(id: string) {
  return prisma.queueItemDocument.findUnique({
    where: { id },
    include: {
      item: {
        select: { id: true, origin: true, areaSlug: true, assigneeId: true, createdBy: true },
      },
    },
  });
}

/** Retira o documento (marca, não apaga) e registra o evento, na mesma transação. */
export async function withdrawDocument(params: {
  id: string;
  itemId: string;
  fileName: string;
  by: string | null;
  reason: string;
  now: Date;
}): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.queueItemDocument.update({
      where: { id: params.id },
      data: { withdrawnAt: params.now, withdrawnBy: params.by, withdrawReason: params.reason },
    });
    await tx.queueItemEvent.create({
      data: {
        itemId: params.itemId,
        kind: 'documento_retirado',
        fromValue: params.fileName,
        comment: params.reason,
        actorId: params.by,
        at: params.now,
      },
    });
  });
}

/** As áreas de que a pessoa faz parte hoje. */
export async function currentAreasOf(userId: string): Promise<string[]> {
  const rows = await prisma.userArea.findMany({
    where: { userId, leftAt: null },
    select: { areaSlug: true },
  });
  return rows.map((row) => row.areaSlug);
}

/** A pessoa existe no cadastro de usuários (o responsável é chave estrangeira). */
export async function userExists(userId: string): Promise<boolean> {
  return (await prisma.user.count({ where: { id: userId } })) > 0;
}
