import type { Prisma } from '@prisma/client';

import { prisma } from '@shared/database/prisma';
import { closeWorkItems, openWorkItem } from '@shared/database/workQueue';

import type { Portfolio } from '../utils/investigate';
import type { ComputedBreak } from '../utils/reconcile';

/**
 * A reconciliação lê a carteira do administrador (ingestão), a avaliação do livro (cota
 * gerencial) e o cadastro pelas tabelas, sem importar os módulos deles. Escreve só as suas:
 * execuções, quebras e o histórico das quebras. Nada se apaga.
 */

const iso = (date: Date): string => date.toISOString().slice(0, 10);
const day = (value: string): Date => new Date(`${value}T00:00:00.000Z`);
const num = (value: { toString(): string } | null): number | null =>
  value === null ? null : Number(value.toString());
const toJson = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value ?? {})) as Prisma.InputJsonValue;

/** No mesmo dia, o XML do administrador vence a memória de cálculo (pacote, regra 5). */
const SOURCE_ORDER = ['xml_anbima', 'memoria_de_calculo'];
const sourceRank = (source: string) => {
  const index = SOURCE_ORDER.indexOf(source);
  return index === -1 ? SOURCE_ORDER.length : index;
};

/* ------------------------------------ cadastro ------------------------------------ */

/** As classes vigentes com o nome do fundo, a data do corte do livro e a última carteira. */
export async function classes() {
  const [versions, funds, cutoffs, lastDates] = await Promise.all([
    prisma.fundClassVersion.findMany({
      where: { knownTo: null, validTo: null },
      select: { classId: true, name: true, fundClass: { select: { fundId: true } } },
    }),
    prisma.fundVersion.findMany({
      where: { knownTo: null, validTo: null },
      select: { fundId: true, name: true },
    }),
    prisma.ledgerCutoff.findMany({ select: { classId: true, cutoffDate: true } }),
    prisma.adminPosition.groupBy({
      by: ['classId'],
      where: { knownTo: null, classId: { not: null } },
      _max: { positionDate: true },
      _count: { _all: true },
    }),
  ]);
  const fundNames = new Map(funds.map((f) => [f.fundId, f.name]));
  const cutoffOf = new Map(cutoffs.map((c) => [c.classId, iso(c.cutoffDate)]));
  const last = new Map(lastDates.map((r) => [r.classId as string, r]));
  return versions
    .map((v) => ({
      classId: v.classId,
      className: v.name,
      fundId: v.fundClass.fundId,
      fundName: fundNames.get(v.fundClass.fundId) ?? '—',
      cutoffDate: cutoffOf.get(v.classId) ?? null,
      lastPortfolioDate: last.get(v.classId)?._max.positionDate
        ? iso(last.get(v.classId)!._max.positionDate as Date)
        : null,
      portfolios: last.get(v.classId)?._count._all ?? 0,
    }))
    .sort((a, b) => a.fundName.localeCompare(b.fundName) || a.className.localeCompare(b.className));
}

export async function classLabel(classId: string) {
  return (await classes()).find((c) => c.classId === classId) ?? null;
}

export async function instrumentNames(ids: (string | null)[]) {
  const wanted = [...new Set(ids.filter((v): v is string => Boolean(v)))];
  if (wanted.length === 0) return new Map<string, string>();
  const rows = await prisma.instrumentVersion.findMany({
    where: { instrumentId: { in: wanted }, knownTo: null },
    orderBy: { validFrom: 'asc' },
    select: { instrumentId: true, name: true },
  });
  return new Map(rows.map((r) => [r.instrumentId, r.name]));
}

/** O CNPJ do emissor de cada instrumento, pelo cadastro (o arquivo nem sempre traz). */
export async function instrumentIssuers(ids: (string | null)[]) {
  const wanted = [...new Set(ids.filter((v): v is string => Boolean(v)))];
  if (wanted.length === 0) return new Map<string, string>();
  const rows = await prisma.instrumentVersion.findMany({
    where: { instrumentId: { in: wanted }, knownTo: null, issuerCnpj: { not: null } },
    orderBy: { validFrom: 'asc' },
    select: { instrumentId: true, issuerCnpj: true },
  });
  return new Map(rows.map((r) => [r.instrumentId, r.issuerCnpj as string]));
}

export async function userNames(ids: (string | null)[]) {
  const wanted = [...new Set(ids.filter((v): v is string => Boolean(v)))];
  if (wanted.length === 0) return new Map<string, string>();
  const rows = await prisma.user.findMany({
    where: { id: { in: wanted } },
    select: { id: true, name: true },
  });
  return new Map(rows.map((r) => [r.id, r.name]));
}

/* --------------------------- carteira do administrador --------------------------- */

const positionInclude = {
  lines: { orderBy: { lineOrder: 'asc' } },
  provisions: { orderBy: { provisionOrder: 'asc' } },
} satisfies Prisma.AdminPositionInclude;

type PositionRow = Prisma.AdminPositionGetPayload<{ include: typeof positionInclude }>;

export interface AdminPortfolio extends Portfolio {
  positionId: string;
  reconciled: boolean;
  checks: unknown;
  totalAssets: number;
}

const toPortfolio = (row: PositionRow): AdminPortfolio => ({
  positionId: row.id,
  date: iso(row.positionDate),
  source: row.source,
  reconciled: row.reconciled,
  checks: row.checks,
  totalAssets: Number(row.totalAssets),
  lines: row.lines.map((line) => ({
    instrumentId: line.instrumentId,
    block: line.block,
    description: line.description,
    quantity: num(line.quantity),
    unitPrice: num(line.unitPrice),
    marketValue: Number(line.marketValue),
    maturity: line.maturity ? iso(line.maturity) : null,
    issuerCnpj: line.issuerCnpj,
  })),
  provisions: row.provisions.map((p) => ({
    code: p.code,
    direction: p.direction,
    value: num(p.value) ?? 0,
  })),
  receivables: num(row.receivables),
  payables: num(row.payables),
  quotaCount: Number(row.quotaCount),
  quotaValue: Number(row.quotaValue),
  netAssets: Number(row.netAssets),
});

/** A carteira vigente da classe no dia, pela precedência de fonte. */
export async function adminPortfolioAt(
  classId: string,
  date: string,
): Promise<AdminPortfolio | null> {
  const rows = await prisma.adminPosition.findMany({
    where: { classId, positionDate: day(date), knownTo: null },
    include: positionInclude,
  });
  const best = rows.sort((a, b) => sourceRank(a.source) - sourceRank(b.source))[0];
  return best ? toPortfolio(best) : null;
}

/** A carteira anterior que existe (não o dia anterior do calendário; pacote, regra 6). */
export async function previousAdminPortfolio(
  classId: string,
  date: string,
): Promise<AdminPortfolio | null> {
  const previous = await prisma.adminPosition.findFirst({
    where: { classId, positionDate: { lt: day(date) }, knownTo: null },
    orderBy: { positionDate: 'desc' },
    select: { positionDate: true },
  });
  return previous ? adminPortfolioAt(classId, iso(previous.positionDate)) : null;
}

/** As datas com carteira da classe, da mais nova para a mais velha. */
export async function portfolioDates(classId: string, limit: number): Promise<string[]> {
  const rows = await prisma.adminPosition.findMany({
    where: { classId, knownTo: null },
    distinct: ['positionDate'],
    orderBy: { positionDate: 'desc' },
    take: limit,
    select: { positionDate: true },
  });
  return rows.map((r) => iso(r.positionDate));
}

/** As carteiras vigentes que não fecham consigo mesmas, por classe. */
export async function inconsistentPortfolios() {
  const rows = await prisma.adminPosition.findMany({
    where: { knownTo: null, reconciled: false, classId: { not: null }, fundId: { not: null } },
    orderBy: { positionDate: 'asc' },
    select: {
      classId: true,
      fundId: true,
      positionDate: true,
      source: true,
      netAssets: true,
      totalAssets: true,
      receivables: true,
      payables: true,
    },
  });
  return rows.map((r) => ({
    classId: r.classId as string,
    fundId: r.fundId as string,
    date: iso(r.positionDate),
    source: r.source,
    netAssets: Number(r.netAssets),
    totalAssets: Number(r.totalAssets),
    receivables: num(r.receivables) ?? 0,
    payables: num(r.payables) ?? 0,
  }));
}

/* ------------------------------------ o livro ------------------------------------ */

export interface BookValuation {
  id: string;
  runAt: Date;
  lines: {
    instrumento_id: string;
    quantidade: number;
    preco: number | null;
    valor: number | null;
    fonte: string | null;
    data_preco: string | null;
  }[];
  cash: number;
  receivables: number;
  payables: number;
  quotas: number;
  netAssets: number;
  quotaValue: number | null;
  status: string;
  /** Lançamentos do livro registrados depois do cálculo: a avaliação está desatualizada. */
  entriesAfter: number;
}

/** A cota gerencial mais recente da classe no dia: é o livro avaliado, já gravado (ADR 0008). */
export async function bookValuation(classId: string, date: string): Promise<BookValuation | null> {
  const row = await prisma.ledgerValuation.findFirst({
    where: { classId, valuationDate: day(date) },
    orderBy: { runAt: 'desc' },
  });
  if (!row) return null;
  const entriesAfter = await prisma.ledgerEntry.count({
    where: { classId, tradeDate: { lte: day(date) }, recordedAt: { gt: row.runAt } },
  });
  return {
    id: row.id,
    runAt: row.runAt,
    lines: row.lines as BookValuation['lines'],
    cash: Number(row.cash),
    receivables: Number(row.receivables),
    payables: Number(row.payables),
    quotas: Number(row.quotas),
    netAssets: Number(row.netAssets),
    quotaValue: num(row.quotaValue),
    status: row.status,
    entriesAfter,
  };
}

/* ------------------------------ execuções e quebras ------------------------------ */

export async function openBreaks(classId: string) {
  return prisma.reconciliationBreak.findMany({ where: { classId, status: 'aberta' } });
}

export async function justifiedBreaks(classId: string) {
  return prisma.reconciliationBreak.findMany({
    where: { classId, status: 'justificada' },
    orderBy: { closedAt: 'desc' },
  });
}

export interface BreakToOpen extends ComputedBreak {
  details: Record<string, unknown>;
  occurrences?: number;
  firstDate?: string;
}

/**
 * Grava a execução e leva as quebras ao estado que ela achou, numa transação:
 * - a quebra nova abre, com o evento e a pendência na fila do backoffice;
 * - a que continua atualiza o valor e a última data;
 * - a que sumiu fecha como resolvida, e a pendência dela fecha junto.
 */
export async function applyRun(params: {
  fundId: string;
  classId: string;
  date: string;
  adminPositionId: string | null;
  valuationId: string | null;
  methodVersion: string;
  policy: unknown;
  result: unknown;
  /** As quebras a abrir ou atualizar. */
  breaks: BreakToOpen[];
  /** As quebras abertas que esta execução deixou de ver (resolvidas). */
  resolveIds: string[];
  /** Rótulo para a fila: "FUNDO › Classe". */
  subjectLabel: string;
  kindLabels: Record<string, string>;
  dueDate: string;
  by: string | null;
  now: Date;
}) {
  return prisma.$transaction(async (tx) => {
    const run = await tx.reconciliationRun.create({
      data: {
        fundId: params.fundId,
        classId: params.classId,
        date: day(params.date),
        adminPositionId: params.adminPositionId,
        valuationId: params.valuationId,
        methodVersion: params.methodVersion,
        policy: toJson(params.policy),
        result: toJson(params.result),
        breakCount: params.breaks.length,
        runBy: params.by,
      },
      select: { id: true },
    });
    const open = await tx.reconciliationBreak.findMany({
      where: { classId: params.classId, status: 'aberta' },
    });
    const byKey = new Map(open.map((b) => [b.key, b]));
    let opened = 0;
    let updated = 0;
    for (const b of params.breaks) {
      const existing = byKey.get(b.key);
      const values = {
        kind: b.kind,
        label: b.label,
        unit: b.unit,
        book: b.book,
        administrator: b.administrator,
        difference: b.difference,
        financialImpact: b.financialImpact,
        details: toJson(b.details),
        lastRunId: run.id,
      };
      if (existing) {
        const changed = num(existing.difference) !== b.difference;
        await tx.reconciliationBreak.update({
          where: { id: existing.id },
          data: {
            ...values,
            lastDate: iso(existing.lastDate) > params.date ? existing.lastDate : day(params.date),
            occurrences: b.occurrences ?? existing.occurrences,
          },
        });
        if (changed) {
          await tx.reconciliationBreakEvent.create({
            data: {
              breakId: existing.id,
              kind: 'atualizada',
              note: `A diferença mudou na carteira de ${params.date.split('-').reverse().join('/')}.`,
              data: toJson({ de: num(existing.difference), para: b.difference }),
              actorId: params.by,
              at: params.now,
            },
          });
        }
        updated += 1;
        continue;
      }
      const created = await tx.reconciliationBreak.create({
        data: {
          ...values,
          fundId: params.fundId,
          classId: params.classId,
          key: b.key,
          instrumentId: b.instrumentId,
          firstDate: day(b.firstDate ?? params.date),
          lastDate: day(params.date),
          occurrences: b.occurrences ?? 1,
          events: { create: { kind: 'aberta', actorId: params.by, at: params.now } },
        },
        select: { id: true },
      });
      await openWorkItem(
        tx,
        {
          origin: 'reconciliacao',
          kind: b.kind,
          title: `${params.kindLabels[b.kind] ?? b.kind}: ${b.label}`,
          description: `${params.subjectLabel}, carteira de ${params.date.split('-').reverse().join('/')}. Abra a quebra em Operação › Backoffice › Reconciliação.`,
          areaSlug: 'backoffice',
          priority: 'MEDIUM',
          dueDate: params.dueDate,
          subjectType: 'quebra',
          subjectId: created.id,
          subjectLabel: `${params.subjectLabel}: ${b.label}`,
          fundId: params.fundId,
          details: { quebra_id: created.id, tipo: b.kind, diferenca: b.difference },
          sourceRef: { execucao_id: run.id },
          dedupeKey: `quebra:${created.id}`,
        },
        params.by,
        params.now,
      );
      opened += 1;
    }
    for (const id of params.resolveIds) {
      await tx.reconciliationBreak.update({
        where: { id },
        data: {
          status: 'resolvida',
          closedAt: params.now,
          closedBy: params.by,
          closeNote: `Não apareceu mais na execução de ${params.date.split('-').reverse().join('/')}.`,
          lastRunId: run.id,
        },
      });
      await tx.reconciliationBreakEvent.create({
        data: {
          breakId: id,
          kind: 'resolvida',
          note: 'O livro e o administrador passaram a bater.',
          actorId: params.by,
          at: params.now,
        },
      });
      await closeWorkItems(tx, {
        origin: 'reconciliacao',
        subjectId: id,
        status: 'RESOLVED',
        comment: 'A quebra sumiu na reconciliação seguinte.',
        actorId: params.by,
        now: params.now,
      });
    }
    return { runId: run.id, opened, updated, resolved: params.resolveIds.length };
  });
}

export async function lastRuns() {
  const rows = await prisma.reconciliationRun.findMany({
    orderBy: { runAt: 'desc' },
    distinct: ['classId'],
    select: { id: true, classId: true, date: true, runAt: true, breakCount: true, result: true },
  });
  return new Map(rows.map((r) => [r.classId, r]));
}

export async function listBreaks(filter: { status?: string; classId?: string; fundId?: string }) {
  return prisma.reconciliationBreak.findMany({
    where: {
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.classId ? { classId: filter.classId } : {}),
      ...(filter.fundId ? { fundId: filter.fundId } : {}),
    },
    orderBy: [{ status: 'asc' }, { firstDate: 'asc' }],
    take: 500,
  });
}

export async function breakCounts() {
  const rows = await prisma.reconciliationBreak.groupBy({
    by: ['classId', 'status'],
    _count: { _all: true },
  });
  return rows.map((r) => ({ classId: r.classId, status: r.status, count: r._count._all }));
}

export async function findBreak(id: string) {
  return prisma.reconciliationBreak.findUnique({
    where: { id },
    include: { events: { orderBy: { at: 'desc' } } },
  });
}

export async function setCause(
  id: string,
  cause: string,
  note: string | null,
  by: string | null,
  now: Date,
) {
  await prisma.$transaction([
    prisma.reconciliationBreak.update({
      where: { id },
      data: { cause, causeNote: note, causeBy: by },
    }),
    prisma.reconciliationBreakEvent.create({
      data: {
        breakId: id,
        kind: 'causa',
        note,
        data: toJson({ causa: cause }),
        actorId: by,
        at: now,
      },
    }),
  ]);
}

export async function addEvent(
  id: string,
  kind: string,
  note: string | null,
  data: unknown,
  by: string | null,
  now: Date,
) {
  await prisma.reconciliationBreakEvent.create({
    data: { breakId: id, kind, note, data: toJson(data), actorId: by, at: now },
  });
}

/** Fecha a quebra como justificada (a diferença foi aceita, com aprovação) e a pendência dela. */
export async function justify(params: {
  id: string;
  cause: string;
  note: string;
  difference: number | null;
  requestedBy: string;
  approvedBy: string;
  now: Date;
}) {
  await prisma.$transaction(async (tx) => {
    await tx.reconciliationBreak.update({
      where: { id: params.id },
      data: {
        status: 'justificada',
        cause: params.cause,
        causeNote: params.note,
        causeBy: params.requestedBy,
        justifiedDifference: params.difference,
        closedAt: params.now,
        closedBy: params.approvedBy,
        closeNote: params.note,
      },
    });
    await tx.reconciliationBreakEvent.create({
      data: {
        breakId: params.id,
        kind: 'justificada',
        note: params.note,
        data: toJson({ causa: params.cause, pedida_por: params.requestedBy }),
        actorId: params.approvedBy,
        at: params.now,
      },
    });
    await closeWorkItems(tx, {
      origin: 'reconciliacao',
      subjectId: params.id,
      status: 'RESOLVED',
      comment: 'A diferença foi justificada e aprovada.',
      actorId: params.approvedBy,
      now: params.now,
    });
  });
}
