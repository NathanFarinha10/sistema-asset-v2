import { Prisma } from '@prisma/client';

import { prisma } from '@shared/database/prisma';
import {
  closeWorkItems,
  openWorkItem,
  openWorkItemsOf,
  type WorkItemDraft,
} from '@shared/database/workQueue';

/**
 * Leitura e escrita da esteira. Lê o cadastro (fundos, classes, ativos), as carteiras do
 * administrador e o livro pelas próprias consultas, sem importar esses módulos. Toda escrita
 * grava o evento da trilha, o status da operação e a fila numa transação só.
 */

export const QUEUE_ORIGIN = 'esteira';

const iso = (date: Date): string => date.toISOString().slice(0, 10);
const day = (value: string): Date => new Date(`${value}T00:00:00.000Z`);
const num = (value: { toString(): string } | null | undefined): number | null =>
  value === null || value === undefined ? null : Number(value.toString());

const current = { knownTo: null, validTo: null } as const;

/* ------------------------------------ cadastro ------------------------------------ */

export interface ClassInfo {
  classId: string;
  className: string;
  fundId: string;
  fundCnpj: string;
  fundName: string;
}

export async function classInfo(classId: string): Promise<ClassInfo | null> {
  const row = await prisma.fundClass.findUnique({
    where: { id: classId },
    include: {
      versions: { where: { knownTo: null }, orderBy: { validFrom: 'desc' }, take: 1 },
      fund: {
        select: {
          cnpj: true,
          versions: { where: current, take: 1, select: { name: true } },
        },
      },
    },
  });
  if (!row) return null;
  return {
    classId: row.id,
    className: row.versions[0]?.name ?? 'Classe',
    fundId: row.fundId,
    fundCnpj: row.fund.cnpj,
    fundName: row.fund.versions[0]?.name ?? row.fund.cnpj,
  };
}

/** As classes que podem operar: com o fundo, o nome e a carteira mais recente. */
export async function classOptions() {
  const classes = await prisma.fundClass.findMany({
    include: {
      versions: { where: { knownTo: null }, orderBy: { validFrom: 'desc' }, take: 1 },
      fund: {
        select: {
          id: true,
          cnpj: true,
          versions: { where: current, take: 1, select: { name: true } },
        },
      },
    },
  });
  const positions = await prisma.adminPosition.findMany({
    where: { classId: { in: classes.map((c) => c.id) }, knownTo: null },
    orderBy: [{ classId: 'asc' }, { positionDate: 'desc' }, { knownFrom: 'desc' }],
    distinct: ['classId'],
    select: { classId: true, positionDate: true, netAssets: true },
  });
  const byClass = new Map(positions.map((p) => [p.classId, p]));
  return classes
    .filter((c) => c.versions[0] && !(c.versions[0].validTo && c.versions[0].validTo <= new Date()))
    .map((c) => {
      const position = byClass.get(c.id);
      return {
        classId: c.id,
        className: c.versions[0].name,
        fundId: c.fund.id,
        fundCnpj: c.fund.cnpj,
        fundName: c.fund.versions[0]?.name ?? c.fund.cnpj,
        baseDate: position ? iso(position.positionDate) : null,
        netAssets: num(position?.netAssets),
      };
    })
    .sort(
      (a, b) =>
        a.fundName.localeCompare(b.fundName, 'pt-BR') ||
        a.className.localeCompare(b.className, 'pt-BR'),
    );
}

export async function fundNames(fundIds: string[]): Promise<Map<string, string>> {
  const rows = await prisma.fundVersion.findMany({
    where: { fundId: { in: fundIds }, ...current },
    select: { fundId: true, name: true },
  });
  return new Map(rows.map((r) => [r.fundId, r.name]));
}

export async function fundExists(fundId: string): Promise<boolean> {
  return (await prisma.fund.count({ where: { id: fundId } })) > 0;
}

export async function instrumentInfo(instrumentId: string) {
  const version = await prisma.instrumentVersion.findFirst({
    where: { instrumentId, ...current },
    select: { name: true, category: true },
  });
  return version;
}

export async function instrumentNames(ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const rows = await prisma.instrumentVersion.findMany({
    where: { instrumentId: { in: ids }, ...current },
    select: { instrumentId: true, name: true },
  });
  return new Map(rows.map((r) => [r.instrumentId, r.name]));
}

export async function userNames(ids: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.length === 0) return new Map();
  const rows = await prisma.user.findMany({
    where: { id: { in: unique } },
    select: { id: true, name: true },
  });
  return new Map(rows.map((r) => [r.id, r.name]));
}

/* ------------------------------------ carteira-base ------------------------------------ */

export interface BaseLine {
  block: string;
  description: string;
  issuerCnpj: string | null;
  indexer: string | null;
  maturity: string | null;
  marketValue: number;
  fields: Record<string, unknown>;
  isin: string | null;
  code: string | null;
  exposure: string;
  instrumentId: string | null;
  hasRepo: boolean;
}

export interface BasePosition {
  id: string;
  classId: string | null;
  date: string;
  source: string;
  netAssets: number;
  quotaValue: number;
  quotaCount: number;
  lines: BaseLine[];
}

const positionWithLines = {
  id: true,
  classId: true,
  positionDate: true,
  source: true,
  netAssets: true,
  quotaValue: true,
  quotaCount: true,
  lines: {
    select: {
      block: true,
      description: true,
      issuerCnpj: true,
      indexer: true,
      maturity: true,
      marketValue: true,
      fields: true,
      isin: true,
      code: true,
      exposure: true,
      instrumentId: true,
      repo: true,
    },
    orderBy: { lineOrder: 'asc' },
  },
} satisfies Prisma.AdminPositionSelect;

type PositionWithLines = Prisma.AdminPositionGetPayload<{ select: typeof positionWithLines }>;

const toBase = (row: PositionWithLines): BasePosition => ({
  id: row.id,
  classId: row.classId,
  date: iso(row.positionDate),
  source: row.source,
  netAssets: Number(row.netAssets.toString()),
  quotaValue: Number(row.quotaValue.toString()),
  quotaCount: Number(row.quotaCount.toString()),
  lines: row.lines.map((line) => ({
    block: line.block,
    description: line.description,
    issuerCnpj: line.issuerCnpj,
    indexer: line.indexer,
    maturity: line.maturity ? iso(line.maturity) : null,
    marketValue: Number(line.marketValue.toString()),
    fields: (line.fields ?? {}) as Record<string, unknown>,
    isin: line.isin,
    code: line.code,
    exposure: line.exposure,
    instrumentId: line.instrumentId,
    hasRepo: line.repo !== null && line.repo !== undefined,
  })),
});

/**
 * A carteira mais recente da classe até o dia (a vigente, de qualquer fonte; no mesmo dia, a
 * conhecida por último). É a data-base da alçada e do pré-trade.
 */
export async function latestBasePosition(
  classId: string,
  upTo: string,
): Promise<BasePosition | null> {
  const row = await prisma.adminPosition.findFirst({
    where: { classId, knownTo: null, positionDate: { lte: day(upTo) } },
    orderBy: [{ positionDate: 'desc' }, { knownFrom: 'desc' }],
    select: positionWithLines,
  });
  return row ? toBase(row) : null;
}

export async function basePositionById(id: string): Promise<BasePosition | null> {
  const row = await prisma.adminPosition.findUnique({ where: { id }, select: positionWithLines });
  return row ? toBase(row) : null;
}

/** A carteira mais recente de cada classe do fundo até o dia (o PL do fundo é a soma). */
export async function fundBasePositions(fundId: string, upTo: string): Promise<BasePosition[]> {
  const latest = await prisma.adminPosition.findMany({
    where: { fundId, classId: { not: null }, knownTo: null, positionDate: { lte: day(upTo) } },
    orderBy: [{ classId: 'asc' }, { positionDate: 'desc' }, { knownFrom: 'desc' }],
    distinct: ['classId'],
    select: positionWithLines,
  });
  return latest.map(toBase);
}

/* ------------------------------------ alçada ------------------------------------ */

export async function approvalLimitAt(fundId: string, date: string) {
  return prisma.tradeApprovalLimit.findFirst({
    where: { fundId, validFrom: { lte: day(date) } },
    orderBy: [{ validFrom: 'desc' }, { recordedAt: 'desc' }],
  });
}

export async function approvalLimits() {
  return prisma.tradeApprovalLimit.findMany({
    orderBy: [{ fundId: 'asc' }, { validFrom: 'desc' }, { recordedAt: 'desc' }],
  });
}

export async function createApprovalLimit(data: {
  fundId: string;
  limitPct: number;
  validFrom: string;
  reason: string;
  recordedBy: string | null;
}) {
  return prisma.tradeApprovalLimit.create({
    data: { ...data, validFrom: day(data.validFrom) },
  });
}

/* ------------------------------------ operações ------------------------------------ */

const operationInclude = {
  events: {
    orderBy: { recordedAt: 'asc' },
    include: {
      bookings: {
        include: {
          ledgerEntry: {
            select: {
              id: true,
              kind: true,
              tradeDate: true,
              description: true,
              reversedBy: { select: { id: true } },
              legs: { select: { account: true, instrumentId: true, quantity: true, amount: true } },
            },
          },
        },
      },
    },
  },
  committeeItem: {
    include: { minute: { select: { id: true, title: true, meetingDate: true, version: true } } },
  },
} satisfies Prisma.TradeOperationInclude;

export type OperationRow = Prisma.TradeOperationGetPayload<{ include: typeof operationInclude }>;

export async function listOperations(filter: { status?: string; fundId?: string }) {
  return prisma.tradeOperation.findMany({
    where: {
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.fundId ? { fundId: filter.fundId } : {}),
    },
    include: operationInclude,
    orderBy: { requestedAt: 'desc' },
    take: 500,
  });
}

export async function findOperation(id: string): Promise<OperationRow | null> {
  return prisma.tradeOperation.findUnique({ where: { id }, include: operationInclude });
}

export async function openTasksOf(operationIds: string[]) {
  return openWorkItemsOf(prisma, QUEUE_ORIGIN, operationIds);
}

export interface QueuePlan {
  /** Etapas cuja atividade se conclui (o trabalho foi feito). */
  resolveKinds: string[];
  /** Cancela qualquer outra atividade aberta da operação. */
  cancelOpen: boolean;
  open: WorkItemDraft | null;
  comment: string;
}

async function applyQueuePlan(
  tx: Prisma.TransactionClient,
  operationId: string,
  plan: QueuePlan,
  actorId: string | null,
  now: Date,
) {
  if (plan.resolveKinds.length > 0) {
    await closeWorkItems(tx, {
      origin: QUEUE_ORIGIN,
      subjectId: operationId,
      kinds: plan.resolveKinds,
      status: 'RESOLVED',
      comment: plan.comment,
      actorId,
      now,
    });
  }
  if (plan.cancelOpen) {
    await closeWorkItems(tx, {
      origin: QUEUE_ORIGIN,
      subjectId: operationId,
      status: 'CANCELED',
      comment: plan.comment,
      actorId,
      now,
    });
  }
  if (plan.open) await openWorkItem(tx, plan.open, actorId, now);
}

export interface NewOperation {
  fundId: string;
  classId: string;
  instrumentId: string | null;
  side: string;
  segment: string;
  privateCredit: boolean;
  assetLabel: string;
  issuerLabel: string | null;
  indexer: string | null;
  amount: number;
  quantity: number | null;
  unitPrice: number | null;
  rate: number | null;
  maturity: string | null;
  thesis: string;
  basePositionId: string | null;
  baseDate: string | null;
  baseNetAssets: number | null;
  approvalLimitPct: number;
  approvalLimitId: string | null;
  pctOfNetAssets: number | null;
  requiresCommittee: boolean;
  requestedBy: string | null;
}

/** Abre a operação com o registro da solicitação e a atividade da próxima etapa. */
export async function createOperation(
  data: NewOperation,
  queueFor: (operationId: string) => WorkItemDraft,
  now: Date,
): Promise<string> {
  return prisma.$transaction(async (tx) => {
    const operation = await tx.tradeOperation.create({
      data: {
        ...data,
        maturity: data.maturity ? day(data.maturity) : null,
        baseDate: data.baseDate ? day(data.baseDate) : null,
        requestedAt: now,
        events: {
          create: {
            kind: 'solicitacao',
            result: 'positivo',
            note: data.thesis,
            statusAfter: 'em_andamento',
            recordedBy: data.requestedBy,
            recordedAt: now,
          },
        },
      },
    });
    await openWorkItem(tx, queueFor(operation.id), data.requestedBy, now);
    return operation.id;
  });
}

export interface NewEvent {
  kind: string;
  result: string | null;
  note: string | null;
  approvedOn?: string | null;
  committeeItemId?: string | null;
  impact?: Prisma.InputJsonValue;
  engineVersion?: string | null;
  orderDate?: string | null;
  orderQuantity?: number | null;
  orderPrice?: number | null;
  counterparty?: string | null;
}

/**
 * Registra um evento da trilha e, na mesma transação, o novo status, o item da ata consumido
 * (ou liberado), as boletas ligadas e a fila. A operação é relida dentro da transação para
 * recusar a corrida de dois registros ao mesmo tempo.
 */
export async function recordEvent(params: {
  operationId: string;
  expectedStatus: string;
  expectedEvents: number;
  event: NewEvent;
  statusAfter: string;
  committeeItemId?: string | null;
  bookingEntryIds?: string[];
  queue: QueuePlan;
  actorId: string | null;
  now: Date;
}): Promise<{ eventId: string } | { conflict: true }> {
  const { event, now } = params;
  return prisma.$transaction(async (tx) => {
    const fresh = await tx.tradeOperation.findUnique({
      where: { id: params.operationId },
      select: { status: true, _count: { select: { events: true } } },
    });
    if (
      !fresh ||
      fresh.status !== params.expectedStatus ||
      fresh._count.events !== params.expectedEvents
    ) {
      return { conflict: true as const };
    }
    const created = await tx.tradeOperationEvent.create({
      data: {
        operationId: params.operationId,
        kind: event.kind,
        result: event.result,
        note: event.note,
        approvedOn: event.approvedOn ? day(event.approvedOn) : null,
        committeeItemId: event.committeeItemId ?? null,
        impact: event.impact ?? Prisma.JsonNull,
        engineVersion: event.engineVersion ?? null,
        orderDate: event.orderDate ? day(event.orderDate) : null,
        orderQuantity: event.orderQuantity ?? null,
        orderPrice: event.orderPrice ?? null,
        counterparty: event.counterparty ?? null,
        statusAfter: params.statusAfter,
        recordedBy: params.actorId,
        recordedAt: now,
      },
    });
    const closes = params.statusAfter !== 'em_andamento';
    await tx.tradeOperation.update({
      where: { id: params.operationId },
      data: {
        status: params.statusAfter,
        ...(closes ? { closedAt: now } : {}),
        ...(params.committeeItemId !== undefined
          ? { committeeItemId: params.committeeItemId }
          : {}),
      },
    });
    for (const ledgerEntryId of params.bookingEntryIds ?? []) {
      await tx.tradeOperationBooking.create({
        data: {
          operationId: params.operationId,
          eventId: created.id,
          ledgerEntryId,
          linkedBy: params.actorId,
          linkedAt: now,
        },
      });
    }
    await applyQueuePlan(tx, params.operationId, params.queue, params.actorId, now);
    return { eventId: created.id };
  });
}

/* ------------------------------------ boletas ------------------------------------ */

/**
 * As boletas do livro que podem ter executado a operação: da mesma classe, do mesmo sentido,
 * não estornadas, ainda sem operação, a partir da data da aprovação.
 */
export async function candidateBookings(params: {
  classId: string;
  kind: string;
  fromDate: string;
  instrumentId: string | null;
}) {
  const rows = await prisma.ledgerEntry.findMany({
    where: {
      classId: params.classId,
      kind: params.kind,
      source: 'boleta',
      tradeDate: { gte: day(params.fromDate) },
      reversedBy: null,
      tradeBooking: null,
      ...(params.instrumentId ? { legs: { some: { instrumentId: params.instrumentId } } } : {}),
    },
    orderBy: { tradeDate: 'asc' },
    select: {
      id: true,
      kind: true,
      tradeDate: true,
      description: true,
      legs: { select: { account: true, instrumentId: true, quantity: true, amount: true } },
    },
    take: 100,
  });
  return rows;
}

export async function bookingEntries(ids: string[]) {
  return prisma.ledgerEntry.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      classId: true,
      kind: true,
      source: true,
      tradeDate: true,
      reversedBy: { select: { id: true } },
      tradeBooking: { select: { operationId: true } },
      legs: { select: { instrumentId: true } },
    },
  });
}

/* ------------------------------------ quadro de boletas ------------------------------------ */

const BOARD_LIMIT = 500;

/**
 * As boletas do livro (a operação, sem a liquidação nem o estorno) de todos os fundos num
 * período, com a operação da esteira que cada uma executou. Lê o livro pela própria consulta.
 */
export async function listBoletas(filter: {
  from: string;
  to: string;
  fundId?: string;
  kinds: string[];
}) {
  const rows = await prisma.ledgerEntry.findMany({
    where: {
      source: 'boleta',
      kind: { in: filter.kinds },
      tradeDate: { gte: day(filter.from), lte: day(filter.to) },
      ...(filter.fundId ? { fundId: filter.fundId } : {}),
    },
    orderBy: [{ tradeDate: 'desc' }, { recordedAt: 'desc' }],
    take: BOARD_LIMIT + 1,
    select: {
      id: true,
      kind: true,
      tradeDate: true,
      settlementDate: true,
      description: true,
      sourceRef: true,
      recordedAt: true,
      fundId: true,
      classId: true,
      fund: {
        select: { cnpj: true, versions: { where: current, take: 1, select: { name: true } } },
      },
      fundClass: {
        select: {
          versions: {
            where: { knownTo: null },
            orderBy: { validFrom: 'desc' },
            take: 1,
            select: { name: true },
          },
        },
      },
      reversedBy: { select: { id: true } },
      tradeBooking: {
        select: { operation: { select: { id: true, side: true, assetLabel: true, status: true } } },
      },
      legs: {
        orderBy: { legOrder: 'asc' },
        select: {
          account: true,
          quantity: true,
          amount: true,
          instrument: {
            select: {
              id: true,
              versions: {
                where: { knownTo: null },
                orderBy: { validFrom: 'desc' },
                take: 1,
                select: { name: true },
              },
            },
          },
        },
      },
    },
  });
  return { rows: rows.slice(0, BOARD_LIMIT), truncated: rows.length > BOARD_LIMIT };
}
export type BoletaRow = Awaited<ReturnType<typeof listBoletas>>['rows'][number];
