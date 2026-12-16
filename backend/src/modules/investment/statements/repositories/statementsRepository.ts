import { prisma } from '@shared/database/prisma';

import type { PortfolioFigures } from '../utils/autoValues';
import {
  STARTER_TEMPLATES,
  type AutoSource,
  type EntryLine,
  type EntryStatus,
  type LineDef,
  type LineKind,
  type StatementKind,
} from '../utils/statements';

/**
 * Modelos, atribuições e apurações das demonstrações. Lê a carteira publicada e a captação
 * registrada pelas tabelas (sem importar esses módulos) e escreve só as suas. Nada se apaga.
 */

const iso = (date: Date): string => date.toISOString().slice(0, 10);
const day = (value: string): Date => new Date(`${value}T00:00:00.000Z`);
const num = (value: { toString(): string }): number => Number(value.toString());
const numOrNull = (value: { toString(): string } | null): number | null =>
  value === null ? null : Number(value.toString());

/* ------------------------------------ cadastro ------------------------------------ */

export async function classOf(classId: string) {
  return prisma.fundClass.findUnique({
    where: { id: classId },
    select: { id: true, fundId: true },
  });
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

/* ------------------------------------- modelos ------------------------------------- */

export interface TemplateRow {
  id: string;
  key: string;
  version: number;
  name: string;
  description: string | null;
  isSystem: boolean;
  createdBy: string | null;
  createdAt: Date;
  lineCount: number;
  /** As subclasses em que este modelo vale hoje. */
  classCount: number;
}

const lineCreate = (lines: readonly LineDef[]) =>
  lines.map((l, position) => ({
    statement: l.statement,
    section: l.section,
    code: l.code,
    label: l.label,
    kind: l.kind,
    sign: l.sign,
    autoSource: l.autoSource,
    position,
  }));

/** Garante que os modelos-base do sistema existem (a primeira consulta os cria). */
export async function ensureStarterTemplates(): Promise<void> {
  const existing = await prisma.statementTemplate.findMany({
    where: { isSystem: true },
    select: { key: true },
  });
  const have = new Set(existing.map((t) => t.key));
  for (const starter of STARTER_TEMPLATES) {
    if (have.has(starter.key)) continue;
    await prisma.statementTemplate.create({
      data: {
        key: starter.key,
        version: 1,
        name: starter.name,
        description: starter.description,
        isSystem: true,
        lines: { create: lineCreate(starter.lines) },
      },
    });
  }
}

/** Os modelos vigentes (a última versão de cada um, sem os encerrados). */
export async function activeTemplates(): Promise<TemplateRow[]> {
  const rows = await prisma.statementTemplate.findMany({
    where: { endedAt: null },
    orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
    include: {
      _count: { select: { lines: true } },
      assignments: { where: { endedAt: null }, select: { id: true } },
    },
  });
  return rows.map((r) => ({
    id: r.id,
    key: r.key,
    version: r.version,
    name: r.name,
    description: r.description,
    isSystem: r.isSystem,
    createdBy: r.createdBy,
    createdAt: r.createdAt,
    lineCount: r._count.lines,
    classCount: r.assignments.length,
  }));
}

export interface TemplateDetail extends Omit<TemplateRow, 'lineCount' | 'classCount'> {
  endedAt: Date | null;
  lines: (LineDef & { position: number })[];
}

const toLineDef = (r: {
  statement: string;
  section: string;
  code: string | null;
  label: string;
  kind: string;
  sign: number;
  autoSource: string | null;
  position: number;
}): LineDef & { position: number } => ({
  statement: r.statement as StatementKind,
  section: r.section,
  code: r.code,
  label: r.label,
  kind: r.kind as LineKind,
  sign: r.sign,
  autoSource: r.autoSource as AutoSource | null,
  position: r.position,
});

export async function findTemplate(id: string): Promise<TemplateDetail | null> {
  const r = await prisma.statementTemplate.findUnique({
    where: { id },
    include: { lines: { orderBy: { position: 'asc' } } },
  });
  if (!r) return null;
  return {
    id: r.id,
    key: r.key,
    version: r.version,
    name: r.name,
    description: r.description,
    isSystem: r.isSystem,
    createdBy: r.createdBy,
    createdAt: r.createdAt,
    endedAt: r.endedAt,
    lines: r.lines.map(toLineDef),
  };
}

export async function createTemplate(input: {
  key: string;
  name: string;
  description: string | null;
  lines: readonly LineDef[];
  by: string | null;
}): Promise<string> {
  const created = await prisma.statementTemplate.create({
    data: {
      key: input.key,
      version: 1,
      name: input.name,
      description: input.description,
      createdBy: input.by,
      lines: { create: lineCreate(input.lines) },
    },
    select: { id: true },
  });
  return created.id;
}

/**
 * Edita um modelo: abre a versão seguinte, encerra a anterior e passa as subclasses que usavam a
 * anterior para a nova, tudo numa transação. As apurações já feitas guardam as próprias linhas.
 */
export async function replaceTemplate(
  id: string,
  input: { name: string; description: string | null; lines: readonly LineDef[]; by: string | null },
  now: Date,
): Promise<string> {
  return prisma.$transaction(async (tx) => {
    const old = await tx.statementTemplate.findUniqueOrThrow({ where: { id } });
    const latest = await tx.statementTemplate.aggregate({
      where: { key: old.key },
      _max: { version: true },
    });
    const created = await tx.statementTemplate.create({
      data: {
        key: old.key,
        version: (latest._max.version ?? old.version) + 1,
        name: input.name,
        description: input.description,
        createdBy: input.by,
        lines: { create: lineCreate(input.lines) },
      },
      select: { id: true },
    });
    await tx.statementTemplate.update({
      where: { id },
      data: { endedAt: now, endedBy: input.by },
    });
    const open = await tx.statementAssignment.findMany({
      where: { templateId: id, endedAt: null },
      select: { id: true, classId: true },
    });
    for (const assignment of open) {
      await tx.statementAssignment.update({
        where: { id: assignment.id },
        data: { endedAt: now, endedBy: input.by },
      });
      await tx.statementAssignment.create({
        data: { classId: assignment.classId, templateId: created.id, createdBy: input.by },
      });
    }
    return created.id;
  });
}

export async function endTemplate(id: string, by: string | null, now: Date): Promise<void> {
  await prisma.statementTemplate.update({ where: { id }, data: { endedAt: now, endedBy: by } });
}

export async function openAssignmentCount(templateId: string): Promise<number> {
  return prisma.statementAssignment.count({ where: { templateId, endedAt: null } });
}

/* ------------------------------------ atribuição ------------------------------------ */

export async function currentAssignment(classId: string) {
  return prisma.statementAssignment.findFirst({
    where: { classId, endedAt: null },
    select: { id: true, templateId: true, createdAt: true, template: { select: { name: true } } },
  });
}

export async function assignTemplate(
  classId: string,
  templateId: string,
  by: string | null,
  now: Date,
): Promise<void> {
  await prisma.$transaction([
    prisma.statementAssignment.updateMany({
      where: { classId, endedAt: null },
      data: { endedAt: now, endedBy: by },
    }),
    prisma.statementAssignment.create({ data: { classId, templateId, createdBy: by } }),
  ]);
}

/* ------------------------------------- apurações ------------------------------------- */

export interface EntryHead {
  id: string;
  fundId: string;
  classId: string;
  period: string;
  templateId: string | null;
  templateName: string;
  status: EntryStatus;
  source: string;
  createdBy: string | null;
  updatedBy: string | null;
  updatedAt: Date;
  closedBy: string | null;
  closedAt: Date | null;
}

export interface EntryFull extends EntryHead {
  lines: (EntryLine & { id: string })[];
  events: { action: string; note: string | null; by: string | null; at: Date }[];
}

const toEntryLine = (r: {
  id: string;
  statement: string;
  section: string;
  code: string | null;
  label: string;
  kind: string;
  sign: number;
  autoSource: string | null;
  position: number;
  autoValue: { toString(): string } | null;
  value: { toString(): string };
  edited: boolean;
  note: string | null;
}): EntryLine & { id: string } => ({
  id: r.id,
  ...toLineDef(r),
  autoValue: numOrNull(r.autoValue),
  value: num(r.value),
  edited: r.edited,
  note: r.note,
});

const toHead = (r: {
  id: string;
  fundId: string;
  classId: string;
  period: string;
  templateId: string | null;
  templateName: string;
  status: string;
  source: string;
  createdBy: string | null;
  updatedBy: string | null;
  updatedAt: Date;
  closedBy: string | null;
  closedAt: Date | null;
}): EntryHead => ({
  id: r.id,
  fundId: r.fundId,
  classId: r.classId,
  period: r.period,
  templateId: r.templateId,
  templateName: r.templateName,
  status: r.status as EntryStatus,
  source: r.source,
  createdBy: r.createdBy,
  updatedBy: r.updatedBy,
  updatedAt: r.updatedAt,
  closedBy: r.closedBy,
  closedAt: r.closedAt,
});

export async function entryHeads(classId: string): Promise<EntryHead[]> {
  const rows = await prisma.statementEntry.findMany({
    where: { classId },
    orderBy: { period: 'desc' },
  });
  return rows.map(toHead);
}

const fullInclude = {
  lines: { orderBy: { position: 'asc' as const } },
  events: { orderBy: { at: 'asc' as const } },
};

const toFull = (
  r: Parameters<typeof toHead>[0] & {
    lines: Parameters<typeof toEntryLine>[0][];
    events: { action: string; note: string | null; by: string | null; at: Date }[];
  },
): EntryFull => ({
  ...toHead(r),
  lines: r.lines.map(toEntryLine),
  events: r.events.map((e) => ({ action: e.action, note: e.note, by: e.by, at: e.at })),
});

export async function findEntry(classId: string, period: string): Promise<EntryFull | null> {
  const r = await prisma.statementEntry.findUnique({
    where: { classId_period: { classId, period } },
    include: fullInclude,
  });
  return r ? toFull(r) : null;
}

export async function findEntryById(id: string): Promise<EntryFull | null> {
  const r = await prisma.statementEntry.findUnique({ where: { id }, include: fullInclude });
  return r ? toFull(r) : null;
}

/** As apurações fechadas da subclasse num ano, da mais antiga para a mais nova. */
export async function closedEntries(classId: string, year: number): Promise<EntryFull[]> {
  const rows = await prisma.statementEntry.findMany({
    where: { classId, status: 'fechado', period: { startsWith: `${year}-` } },
    orderBy: { period: 'asc' },
    include: fullInclude,
  });
  return rows.map(toFull);
}

export async function createEntry(input: {
  fundId: string;
  classId: string;
  period: string;
  templateId: string;
  templateName: string;
  lines: readonly EntryLine[];
  by: string | null;
}): Promise<string> {
  const created = await prisma.statementEntry.create({
    data: {
      fundId: input.fundId,
      classId: input.classId,
      period: input.period,
      templateId: input.templateId,
      templateName: input.templateName,
      status: 'rascunho',
      source: 'plataforma',
      createdBy: input.by,
      updatedBy: input.by,
      lines: {
        create: input.lines.map((l) => ({
          statement: l.statement,
          section: l.section,
          code: l.code,
          label: l.label,
          kind: l.kind,
          sign: l.sign,
          autoSource: l.autoSource,
          position: l.position,
          autoValue: l.autoValue,
          value: l.value,
          edited: l.edited,
          note: l.note,
        })),
      },
      events: { create: { action: 'iniciada', by: input.by } },
    },
    select: { id: true },
  });
  return created.id;
}

/** Grava valores e notas das linhas, e a sugestão nova quando há (recálculo). */
export async function saveLines(
  entryId: string,
  lines: {
    id: string;
    value: number;
    note: string | null;
    edited: boolean;
    autoValue?: number | null;
  }[],
  event: { action: 'editada' | 'recalculada'; by: string | null; note?: string | null },
  now: Date,
): Promise<void> {
  await prisma.$transaction([
    ...lines.map((l) =>
      prisma.statementEntryLine.update({
        where: { id: l.id },
        data: {
          value: l.value,
          note: l.note,
          edited: l.edited,
          ...(l.autoValue !== undefined ? { autoValue: l.autoValue } : {}),
        },
      }),
    ),
    prisma.statementEntry.update({
      where: { id: entryId },
      data: { updatedBy: event.by, updatedAt: now },
    }),
    prisma.statementEntryEvent.create({
      data: { entryId, action: event.action, by: event.by, note: event.note ?? null, at: now },
    }),
  ]);
}

export async function setStatus(
  entryId: string,
  status: EntryStatus,
  by: string | null,
  now: Date,
  note: string | null,
): Promise<void> {
  await prisma.$transaction([
    prisma.statementEntry.update({
      where: { id: entryId },
      data: {
        status,
        updatedBy: by,
        updatedAt: now,
        closedBy: status === 'fechado' ? by : null,
        closedAt: status === 'fechado' ? now : null,
      },
    }),
    prisma.statementEntryEvent.create({
      data: {
        entryId,
        action: status === 'fechado' ? 'fechada' : 'reaberta',
        by,
        note,
        at: now,
      },
    }),
  ]);
}

/* ----------------------------- carteira e captação (leitura) ----------------------------- */

const knownNow = { knownTo: null, status: 'publicada' } as const;

/** As competências (`AAAA-MM`) em que a subclasse tem carteira publicada. */
export async function portfolioMonths(classId: string): Promise<string[]> {
  const rows = await prisma.adminPosition.findMany({
    where: { classId, ...knownNow },
    distinct: ['positionDate'],
    select: { positionDate: true },
  });
  return [...new Set(rows.map((r) => iso(r.positionDate).slice(0, 7)))];
}

const figuresOf = async (
  classId: string,
  range: { gte?: Date; lt?: Date },
): Promise<PortfolioFigures | null> => {
  const position = await prisma.adminPosition.findFirst({
    where: { classId, positionDate: range, ...knownNow },
    orderBy: [{ positionDate: 'desc' }, { knownFrom: 'desc' }],
    select: {
      id: true,
      positionDate: true,
      netAssets: true,
      totalAssets: true,
      receivables: true,
      payables: true,
    },
  });
  if (!position) return null;
  const cash = await prisma.adminPositionLine.aggregate({
    where: { positionId: position.id, block: 'caixa' },
    _sum: { marketValue: true },
  });
  return {
    date: iso(position.positionDate),
    netAssets: num(position.netAssets),
    totalAssets: num(position.totalAssets),
    receivables: numOrNull(position.receivables),
    payables: numOrNull(position.payables),
    cash: cash._sum.marketValue ? num(cash._sum.marketValue) : 0,
  };
};

/** A última carteira publicada do mês e a última antes dele. */
export async function monthPortfolios(classId: string, period: string) {
  const start = day(`${period}-01`);
  const next = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1));
  const [current, previous] = await Promise.all([
    figuresOf(classId, { gte: start, lt: next }),
    figuresOf(classId, { lt: start }),
  ]);
  return { current, previous };
}

/** Aportes menos resgates (não anulados) com liquidação no mês. */
export async function netCapitalOfMonth(classId: string, period: string): Promise<number> {
  const start = day(`${period}-01`);
  const next = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1));
  const rows = await prisma.fundCapitalFlow.findMany({
    where: { classId, annulledAt: null, flowDate: { gte: start, lt: next } },
    select: { kind: true, amount: true },
  });
  return rows.reduce((sum, r) => sum + (r.kind === 'aporte' ? num(r.amount) : -num(r.amount)), 0);
}
