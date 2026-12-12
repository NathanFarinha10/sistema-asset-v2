import type { Prisma } from '@prisma/client';

import { prisma } from '@shared/database/prisma';

import type { FlowRow } from '../utils/cashFlow';
import {
  applyFlowAdjustments,
  FLOW_RUBRICS,
  isFlowRubric,
  type AppliedAdjustment,
  type FlowAdjustment,
  type FlowRubric,
} from '../utils/flowAdjustments';
import type {
  ImportFinding,
  PlannedMeasurement,
  PlannedMovement,
  PlannedValuation,
  ProjectDataset,
  ProjectFacts,
} from '../utils/legacyImport';

/**
 * Os dados do Real Estate Equity (tabelas `equity_*`). Só se acrescenta: reimportar fecha o
 * conhecimento do que mudou (`known_to`) e abre o novo, nunca apaga (ADR 0004). O tempo de
 * validade é a própria data da linha.
 */

type Tx = Prisma.TransactionClient;

const toJson = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const isoDay = (date: Date) => date.toISOString().slice(0, 10);
const money = (value: number) => Math.round(value * 100) / 100;
const dec = (value: { toNumber(): number } | null) => (value === null ? null : value.toNumber());

/* ------------------------------ o que o sistema sabe de um projeto ------------------------------ */

const FLOW_KEYS: readonly (keyof FlowRow)[] = FLOW_RUBRICS;

/** Só os valores informados: nulo é "não lançado" e não se grava como zero. */
function flowValues(row: FlowRow): Record<string, number> {
  const values: Record<string, number> = {};
  for (const key of FLOW_KEYS) {
    const value = row[key];
    if (typeof value === 'number') values[key] = value;
  }
  return values;
}

function toFlowRow(month: string, event: string | null, values: unknown): FlowRow {
  const stored = (values ?? {}) as Record<string, number>;
  const row = { month, event } as Record<string, unknown>;
  for (const key of FLOW_KEYS) row[key] = typeof stored[key] === 'number' ? stored[key] : null;
  return row as unknown as FlowRow;
}

const toAdjustment = (row: {
  month: string;
  rubric: string;
  value: { toNumber(): number };
  reason: string;
  baseValue: { toNumber(): number } | null;
  recordedBy: string | null;
  knownFrom: Date;
}): FlowAdjustment[] =>
  isFlowRubric(row.rubric)
    ? [
        {
          month: row.month,
          rubric: row.rubric,
          value: row.value.toNumber(),
          reason: row.reason,
          baseValueThen: row.baseValue === null ? null : row.baseValue.toNumber(),
          recordedBy: row.recordedBy,
          knownFrom: row.knownFrom.toISOString(),
        },
      ]
    : [];

export interface ProjectData {
  facts: (ProjectFacts & { validFrom: string }) | null;
  /** O fluxo já com os ajustes do analista por cima da base (ADR 0013). */
  flowRows: FlowRow[];
  /** Os ajustes que valem, cada um com o valor da base de agora ao lado. */
  adjustments: AppliedAdjustment[];
  movements: (PlannedMovement & { origin: string })[];
  valuations: PlannedValuation[];
  measurements: PlannedMeasurement[];
}

/** O que o sistema sabia de um projeto em `knownAt` (padrão: o que sabe hoje). */
export async function readProjectData(instrumentId: string, knownAt: Date): Promise<ProjectData> {
  const known = (extra: object = {}) => ({
    instrumentId,
    knownFrom: { lte: knownAt },
    OR: [{ knownTo: null }, { knownTo: { gt: knownAt } }],
    ...extra,
  });
  const [flow, adjustmentRows, movements, valuations, measures, facts] = await Promise.all([
    prisma.equityFlowRow.findMany({ where: known(), orderBy: { month: 'asc' } }),
    prisma.equityFlowAdjustment.findMany({
      where: known(),
      orderBy: [{ month: 'asc' }, { rubric: 'asc' }],
    }),
    prisma.equityCapitalMovement.findMany({
      where: known(),
      orderBy: [{ date: 'asc' }, { kind: 'asc' }],
    }),
    prisma.equityValuation.findMany({ where: known(), orderBy: { valuationDate: 'asc' } }),
    prisma.equityMeasurement.findMany({ where: known(), orderBy: { measuredOn: 'asc' } }),
    prisma.equityProjectFacts.findMany({ where: known(), orderBy: { validFrom: 'desc' }, take: 1 }),
  ]);
  const latest = facts[0];
  const { rows, applied } = applyFlowAdjustments(
    flow.map((r) => toFlowRow(r.month, r.event, r.values)),
    adjustmentRows.flatMap(toAdjustment),
  );
  return {
    facts: latest
      ? { ...(latest.facts as unknown as ProjectFacts), validFrom: isoDay(latest.validFrom) }
      : null,
    flowRows: rows,
    adjustments: applied,
    movements: movements.map((m) => ({
      date: isoDay(m.date),
      kind: m.kind as 'aporte' | 'distribuicao',
      value: m.value.toNumber(),
      note: m.note,
      origin: m.origin,
    })),
    valuations: valuations.map((v) => ({
      date: isoDay(v.valuationDate),
      method: v.method as PlannedValuation['method'],
      value: v.value.toNumber(),
      basis: 'projeto_100',
      note: v.note,
    })),
    measurements: measures.map((m) => ({
      date: isoDay(m.measuredOn),
      constructionPct: dec(m.constructionPct),
      salesPct: dec(m.salesPct),
      accumulatedRevenue: dec(m.accumulatedRevenue),
      accumulatedCost: dec(m.accumulatedCost),
    })),
  };
}

/** Os projetos que têm dado no Equity: o instrumento e o nome, no que o sistema sabe em `knownAt`. */
export async function projectsWithData(knownAt: Date) {
  const rows = await prisma.equityFlowRow.findMany({
    where: { knownFrom: { lte: knownAt }, OR: [{ knownTo: null }, { knownTo: { gt: knownAt } }] },
    distinct: ['instrumentId'],
    select: { instrumentId: true },
  });
  const ids = rows.map((r) => r.instrumentId);
  const versions = await prisma.instrumentVersion.findMany({
    where: { instrumentId: { in: ids }, knownTo: null, validTo: null },
    select: { instrumentId: true, name: true },
  });
  const names = new Map(versions.map((v) => [v.instrumentId, v.name]));
  return ids
    .map((id) => ({ instrumentId: id, name: names.get(id) ?? id }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/* -------------------------------------- casamento com o cadastro -------------------------------------- */

/** O instrumento de cada código da planilha (`rotulo_fonte` da fonte `sistema_anterior`). */
export async function instrumentsByCode(codes: readonly string[]): Promise<Map<string, string>> {
  const rows = await prisma.instrumentIdentifier.findMany({
    where: {
      kind: 'rotulo_fonte',
      source: 'sistema_anterior',
      knownTo: null,
      value: { in: [...codes] },
    },
    select: { value: true, instrumentId: true },
  });
  return new Map(rows.map((r) => [r.value, r.instrumentId]));
}

/* ------------------------------------------- lotes ------------------------------------------- */

export interface BatchFile {
  name: string;
  sha256: string;
  size: number;
}

/**
 * O ÚLTIMO lote da fonte, se ele tem exatamente estes arquivos (mesmos nomes e hashes). Só o
 * último conta: reimportar arquivos de um lote antigo depois de outro mais novo é uma mudança (o
 * estado atual vem do mais novo) e precisa abrir um lote novo.
 */
export async function findBatchWithFiles(
  source: string,
  files: readonly BatchFile[],
  planVersion: string,
) {
  const key = (list: readonly { name: string; sha256: string }[]) =>
    JSON.stringify(
      list.map((f) => [f.name, f.sha256]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
    );
  const latest = await prisma.equityImportBatch.findFirst({
    where: { source },
    orderBy: { importedAt: 'desc' },
    select: { id: true, files: true, counts: true, importedAt: true },
  });
  if (!latest) return null;
  // Uma regra de ingestão nova muda o que se grava dos mesmos arquivos: a versão do planejador
  // faz parte da identidade do lote.
  if ((latest.counts as { planVersion?: string } | null)?.planVersion !== planVersion) return null;
  return key(latest.files as unknown as BatchFile[]) === key(files) ? latest : null;
}

export async function createBatch(
  tx: Tx,
  input: {
    source: string;
    referenceDate: string;
    files: readonly BatchFile[];
    counts: unknown;
    findings: readonly ImportFinding[];
    importedBy: string | null;
    now: Date;
  },
) {
  const batch = await tx.equityImportBatch.create({
    data: {
      source: input.source,
      referenceDate: day(input.referenceDate),
      files: toJson(input.files),
      counts: toJson(input.counts),
      findings: toJson(input.findings),
      importedAt: input.now,
      importedBy: input.importedBy,
    },
    select: { id: true },
  });
  return batch.id;
}

/* ---------------------------------- aplicar um projeto ---------------------------------- */

export interface ApplyResult {
  /** Quantas linhas abriram e quantas tiveram o conhecimento fechado, por tabela. */
  opened: Record<'flow' | 'movements' | 'valuations' | 'measurements' | 'facts', number>;
  closed: Record<'flow' | 'movements' | 'valuations' | 'measurements' | 'facts', number>;
}

/** O valor com as chaves de objeto em ordem: o JSONB do banco não guarda a ordem em que gravamos. */
function stable(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stable);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, v]) => [key, stable(v)]),
    );
  }
  return value;
}

const same = (a: unknown, b: unknown) => JSON.stringify(stable(a)) === JSON.stringify(stable(b));

/**
 * Aplica o conjunto de dados de um projeto: para cada tabela, se o que o sistema sabe é igual ao
 * novo, não faz nada (reimportar o mesmo arquivo não muda nada); se mudou, fecha o conhecimento de
 * tudo que estava aberto e abre o novo. Nada se apaga.
 */
export async function applyProjectDataset(
  tx: Tx,
  instrumentId: string,
  batchId: string,
  dataset: ProjectDataset,
  now: Date,
): Promise<ApplyResult> {
  const result: ApplyResult = {
    opened: { flow: 0, movements: 0, valuations: 0, measurements: 0, facts: 0 },
    closed: { flow: 0, movements: 0, valuations: 0, measurements: 0, facts: 0 },
  };
  const open = { instrumentId, knownTo: null };
  const close = { knownTo: now };

  // Fluxo por rubrica.
  {
    const current = await tx.equityFlowRow.findMany({ where: open, orderBy: { month: 'asc' } });
    const canonicalOld = current.map((r) => [r.month, r.event, r.values]);
    const canonicalNew = dataset.flowRows.map((r) => [r.month, r.event, flowValues(r)]);
    if (!same(canonicalOld, canonicalNew)) {
      result.closed.flow = (await tx.equityFlowRow.updateMany({ where: open, data: close })).count;
      await tx.equityFlowRow.createMany({
        data: dataset.flowRows.map((r) => ({
          instrumentId,
          batchId,
          month: r.month,
          event: r.event,
          values: toJson(flowValues(r)),
          knownFrom: now,
        })),
      });
      result.opened.flow = dataset.flowRows.length;
    }
  }

  // Aportes e distribuições (capital modelado).
  {
    const current = await tx.equityCapitalMovement.findMany({
      where: open,
      orderBy: [{ date: 'asc' }, { kind: 'asc' }, { value: 'asc' }],
    });
    const canonicalOld = current.map((m) => [isoDay(m.date), m.kind, money(m.value.toNumber())]);
    const canonicalNew = [...dataset.movements]
      .sort(
        (a, b) => a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind) || a.value - b.value,
      )
      .map((m) => [m.date, m.kind, money(m.value)]);
    if (!same(canonicalOld, canonicalNew)) {
      result.closed.movements = (
        await tx.equityCapitalMovement.updateMany({ where: open, data: close })
      ).count;
      await tx.equityCapitalMovement.createMany({
        data: dataset.movements.map((m) => ({
          instrumentId,
          batchId,
          date: day(m.date),
          kind: m.kind,
          value: m.value,
          origin: 'modelado_planilha',
          note: m.note,
          knownFrom: now,
        })),
      });
      result.opened.movements = dataset.movements.length;
    }
  }

  // Marcações.
  {
    const current = await tx.equityValuation.findMany({
      where: open,
      orderBy: [{ valuationDate: 'asc' }, { method: 'asc' }],
    });
    const canonicalOld = current.map((v) => [
      isoDay(v.valuationDate),
      v.method,
      money(v.value.toNumber()),
      v.basis,
    ]);
    const canonicalNew = dataset.valuations.map((v) => [v.date, v.method, money(v.value), v.basis]);
    if (!same(canonicalOld, canonicalNew)) {
      result.closed.valuations = (
        await tx.equityValuation.updateMany({ where: open, data: close })
      ).count;
      await tx.equityValuation.createMany({
        data: dataset.valuations.map((v) => ({
          instrumentId,
          batchId,
          valuationDate: day(v.date),
          method: v.method,
          value: v.value,
          basis: v.basis,
          note: v.note,
          knownFrom: now,
        })),
      });
      result.opened.valuations = dataset.valuations.length;
    }
  }

  // Medições.
  {
    const current = await tx.equityMeasurement.findMany({
      where: open,
      orderBy: { measuredOn: 'asc' },
    });
    const round4 = (v: number | null) => (v === null ? null : Math.round(v * 10_000) / 10_000);
    const canonicalOld = current.map((m) => [
      isoDay(m.measuredOn),
      round4(dec(m.constructionPct)),
      round4(dec(m.salesPct)),
      dec(m.accumulatedRevenue),
      dec(m.accumulatedCost),
    ]);
    const canonicalNew = dataset.measurements.map((m) => [
      m.date,
      round4(m.constructionPct),
      round4(m.salesPct),
      m.accumulatedRevenue === null ? null : money(m.accumulatedRevenue),
      m.accumulatedCost === null ? null : money(m.accumulatedCost),
    ]);
    if (!same(canonicalOld, canonicalNew)) {
      result.closed.measurements = (
        await tx.equityMeasurement.updateMany({ where: open, data: close })
      ).count;
      await tx.equityMeasurement.createMany({
        data: dataset.measurements.map((m) => ({
          instrumentId,
          batchId,
          measuredOn: day(m.date),
          constructionPct: m.constructionPct,
          salesPct: m.salesPct,
          accumulatedRevenue: m.accumulatedRevenue,
          accumulatedCost: m.accumulatedCost,
          knownFrom: now,
        })),
      });
      result.opened.measurements = dataset.measurements.length;
    }
  }

  // Dados do projeto na planilha, com a data-base do arquivo como vigência.
  {
    const current = await tx.equityProjectFacts.findFirst({
      where: open,
      orderBy: { validFrom: 'desc' },
    });
    if (!current || !same(current.facts, toJson(dataset.facts))) {
      if (current) {
        result.closed.facts = (
          await tx.equityProjectFacts.updateMany({ where: open, data: close })
        ).count;
      }
      await tx.equityProjectFacts.create({
        data: {
          instrumentId,
          batchId,
          facts: toJson(dataset.facts),
          validFrom: day(isoDay(now)),
          knownFrom: now,
        },
      });
      result.opened.facts = 1;
    }
  }

  return result;
}

/* -------------------------------------- ajustes do analista -------------------------------------- */

/** O valor que a planilha traz hoje para a célula (nulo: a planilha não lança a rubrica no mês). */
export async function readBaseFlowValue(
  instrumentId: string,
  month: string,
  rubric: FlowRubric,
): Promise<{ hasFlow: boolean; value: number | null }> {
  const rows = await prisma.equityFlowRow.findMany({
    where: { instrumentId, knownTo: null },
    select: { month: true, values: true },
  });
  const row = rows.find((r) => r.month === month);
  const stored = (row?.values ?? {}) as Record<string, number>;
  return {
    hasFlow: rows.length > 0,
    value: typeof stored[rubric] === 'number' ? stored[rubric] : null,
  };
}

/**
 * Grava o ajuste: fecha o conhecimento do que valia para a célula e abre o novo (nada se apaga). O
 * valor da base de agora fica anotado para a tela dizer se a planilha mudou depois.
 */
export async function setFlowAdjustment(input: {
  instrumentId: string;
  month: string;
  rubric: FlowRubric;
  value: number;
  reason: string;
  baseValue: number | null;
  recordedBy: string | null;
  now: Date;
}): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.equityFlowAdjustment.updateMany({
      where: {
        instrumentId: input.instrumentId,
        month: input.month,
        rubric: input.rubric,
        knownTo: null,
      },
      data: { knownTo: input.now },
    });
    await tx.equityFlowAdjustment.create({
      data: {
        instrumentId: input.instrumentId,
        month: input.month,
        rubric: input.rubric,
        value: input.value,
        reason: input.reason,
        baseValue: input.baseValue,
        knownFrom: input.now,
        recordedBy: input.recordedBy,
      },
    });
  });
}

/** Solta o ajuste: só fecha o conhecimento, e a célula volta ao valor da base. Devolve quantos fechou. */
export async function releaseFlowAdjustment(input: {
  instrumentId: string;
  month: string;
  rubric: FlowRubric;
  now: Date;
}): Promise<number> {
  const result = await prisma.equityFlowAdjustment.updateMany({
    where: {
      instrumentId: input.instrumentId,
      month: input.month,
      rubric: input.rubric,
      knownTo: null,
    },
    data: { knownTo: input.now },
  });
  return result.count;
}
export function inTransaction<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
  return prisma.$transaction(work, { timeout: 120_000, maxWait: 30_000 });
}
