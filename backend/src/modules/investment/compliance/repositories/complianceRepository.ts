import type { Prisma } from '@prisma/client';

import { prisma } from '@shared/database/prisma';
import { closeWorkItems, openWorkItem } from '@shared/database/workQueue';

import type { AssessedCheck, BreachPlan } from '../utils/assessment';
import { QUEUE_ORIGIN } from '../utils/policy';
import type { InstrumentInfo, PortfolioLine } from '@shared/domain/portfolioPositions';

/**
 * O enquadramento lê o cadastro (fundos, subclasses, instrumentos, emissores) e a carteira do
 * administrador pelas tabelas, sem importar os módulos deles. Escreve só as suas: configuração,
 * regras, execuções, rompimentos e o histórico dos rompimentos. Nada se apaga.
 */

const iso = (date: Date): string => date.toISOString().slice(0, 10);
const day = (value: string): Date => new Date(`${value}T00:00:00.000Z`);
const br = (value: string): string => value.split('-').reverse().join('/');
const toJson = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value ?? {})) as Prisma.InputJsonValue;

/** No mesmo dia, o XML do administrador vence a memória de cálculo. */
const SOURCE_ORDER = ['xml_anbima', 'memoria_de_calculo'];
const sourceRank = (source: string) => {
  const index = SOURCE_ORDER.indexOf(source);
  return index === -1 ? SOURCE_ORDER.length : index;
};

/* ------------------------------------ cadastro ------------------------------------ */

export interface FundRow {
  fundId: string;
  fundName: string;
  /** O tipo ANBIMA da ficha do fundo. */
  typeCode: string | null;
  classes: { classId: string; className: string }[];
}

/** Os fundos com as subclasses vigentes (a subclasse encerrada não se avalia). */
export async function funds(now: Date): Promise<FundRow[]> {
  const [fundVersions, classVersions] = await Promise.all([
    prisma.fundVersion.findMany({
      where: { knownTo: null, validTo: null },
      select: { fundId: true, name: true, anbimaTypeCode: true },
    }),
    prisma.fundClassVersion.findMany({
      where: { knownTo: null },
      orderBy: { validFrom: 'asc' },
      select: {
        classId: true,
        name: true,
        validTo: true,
        fundClass: { select: { fundId: true } },
      },
    }),
  ]);
  // A versão mais nova de cada subclasse diz se ela ainda vale.
  const latest = new Map<string, (typeof classVersions)[number]>();
  for (const v of classVersions) latest.set(v.classId, v);
  return fundVersions
    .map((f) => ({
      fundId: f.fundId,
      fundName: f.name,
      typeCode: f.anbimaTypeCode,
      classes: [...latest.values()]
        .filter((c) => c.fundClass.fundId === f.fundId && !(c.validTo && c.validTo <= now))
        .map((c) => ({ classId: c.classId, className: c.name }))
        .sort((a, b) => a.className.localeCompare(b.className, 'pt-BR')),
    }))
    .sort((a, b) => a.fundName.localeCompare(b.fundName, 'pt-BR'));
}

export async function instrumentInfos(ids: (string | null)[]) {
  const wanted = [...new Set(ids.filter((v): v is string => Boolean(v)))];
  const map = new Map<string, InstrumentInfo>();
  if (wanted.length === 0) return map;
  const rows = await prisma.instrumentVersion.findMany({
    where: { instrumentId: { in: wanted }, knownTo: null },
    orderBy: { validFrom: 'asc' },
    select: { instrumentId: true, name: true, category: true, issuerCnpj: true },
  });
  for (const r of rows) {
    map.set(r.instrumentId, { name: r.name, category: r.category, issuerCnpj: r.issuerCnpj });
  }
  return map;
}

export async function issuerNames(cnpjs: (string | null)[]) {
  const wanted = [...new Set(cnpjs.filter((v): v is string => Boolean(v)))];
  const map = new Map<string, string>();
  if (wanted.length === 0) return map;
  const rows = await prisma.issuerVersion.findMany({
    where: { knownTo: null, validTo: null, name: { not: null }, issuer: { cnpj: { in: wanted } } },
    select: { name: true, issuer: { select: { cnpj: true } } },
  });
  for (const r of rows) if (r.name) map.set(r.issuer.cnpj, r.name);
  return map;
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

export interface ClassPortfolio {
  classId: string;
  positionId: string;
  date: string;
  source: string;
  netAssets: number;
  lines: PortfolioLine[];
}

/** A carteira vigente mais recente da subclasse até o dia; no mesmo dia, pela precedência de fonte. */
export async function latestPortfolio(
  classId: string,
  upTo: string,
): Promise<ClassPortfolio | null> {
  const latest = await prisma.adminPosition.findFirst({
    where: { classId, knownTo: null, positionDate: { lte: day(upTo) } },
    orderBy: { positionDate: 'desc' },
    select: { positionDate: true },
  });
  if (!latest) return null;
  const rows = await prisma.adminPosition.findMany({
    where: { classId, knownTo: null, positionDate: latest.positionDate },
    select: {
      id: true,
      source: true,
      netAssets: true,
      knownFrom: true,
      lines: {
        orderBy: { lineOrder: 'asc' },
        select: {
          block: true,
          description: true,
          isin: true,
          code: true,
          issuerCnpj: true,
          indexer: true,
          marketValue: true,
          exposure: true,
          instrumentId: true,
        },
      },
    },
  });
  const best = rows.sort(
    (a, b) =>
      sourceRank(a.source) - sourceRank(b.source) || b.knownFrom.getTime() - a.knownFrom.getTime(),
  )[0];
  return {
    classId,
    positionId: best.id,
    date: iso(latest.positionDate),
    source: best.source,
    netAssets: Number(best.netAssets),
    lines: best.lines.map((l) => ({ ...l, marketValue: Number(l.marketValue) })),
  };
}

/* ------------------------------ configuração e regras ------------------------------ */

export async function currentSettings() {
  const rows = await prisma.complianceSetting.findMany({ where: { validTo: null } });
  return new Map(rows.map((r) => [r.fundId, r]));
}

export async function fundExists(fundId: string) {
  return (await prisma.fund.count({ where: { id: fundId } })) > 0;
}

export async function classOfFund(classId: string, fundId: string) {
  return (await prisma.fundClass.count({ where: { id: classId, fundId } })) > 0;
}

/** Grava a configuração nova e encerra a que valia, na véspera, numa transação. */
export async function setSetting(data: {
  fundId: string;
  basis: string;
  profile: string;
  note: string;
  validFrom: string;
  by: string | null;
  now: Date;
}) {
  const previousEnd = new Date(day(data.validFrom).getTime() - 86_400_000);
  return prisma.$transaction(async (tx) => {
    await tx.complianceSetting.updateMany({
      where: { fundId: data.fundId, validTo: null },
      data: { validTo: previousEnd, endedBy: data.by, endedAt: data.now },
    });
    const created = await tx.complianceSetting.create({
      data: {
        fundId: data.fundId,
        basis: data.basis,
        profile: data.profile,
        note: data.note,
        validFrom: day(data.validFrom),
        createdBy: data.by,
      },
      select: { id: true },
    });
    return created.id;
  });
}

/** As regras cadastradas que valem no dia. */
export async function rulesAt(date: string) {
  return prisma.complianceRule.findMany({
    where: {
      validFrom: { lte: day(date) },
      OR: [{ validTo: null }, { validTo: { gte: day(date) } }],
    },
    orderBy: { createdAt: 'asc' },
  });
}

export async function listRules(fundId?: string) {
  return prisma.complianceRule.findMany({
    where: fundId ? { fundId } : {},
    orderBy: [{ validTo: { sort: 'desc', nulls: 'first' } }, { createdAt: 'desc' }],
  });
}

export async function findRule(id: string) {
  return prisma.complianceRule.findUnique({ where: { id } });
}

export async function createRule(data: {
  fundId: string;
  classId: string | null;
  name: string;
  kind: string;
  target: string | null;
  limitPct: number;
  direction: string;
  severity: string;
  source: string;
  clause: string;
  note: string | null;
  validFrom: string;
  by: string | null;
}) {
  const created = await prisma.complianceRule.create({
    data: {
      fundId: data.fundId,
      classId: data.classId,
      name: data.name,
      kind: data.kind,
      target: data.target,
      limitPct: data.limitPct,
      direction: data.direction,
      severity: data.severity,
      source: data.source,
      clause: data.clause,
      note: data.note,
      validFrom: day(data.validFrom),
      createdBy: data.by,
    },
    select: { id: true },
  });
  return created.id;
}

export async function endRule(id: string, until: string, by: string | null, now: Date) {
  await prisma.complianceRule.update({
    where: { id },
    data: { validTo: day(until), endedBy: by, endedAt: now },
  });
}

/* ------------------------------ execuções e rompimentos ------------------------------ */

export async function knownBreaches(scopeKey: string) {
  return prisma.complianceBreach.findMany({
    where: { scopeKey, status: { in: ['aberto', 'excecao'] } },
    select: { id: true, ruleKey: true, status: true, lastDate: true, exceptionUntil: true },
  });
}

const breachValues = (check: AssessedCheck, runId: string) => ({
  ruleName: check.name,
  kind: check.kind,
  target: check.target,
  severity: check.severity,
  source: check.source,
  limitPct: check.limitPct,
  direction: check.direction,
  actual: check.actual ?? 0,
  details: toJson({
    composicao: check.contributors,
    clausula: check.clause,
    modelo: check.template,
    mede_securitizadora: check.measuresSecuritizer,
  }),
  lastRunId: runId,
});

/**
 * Grava a execução e leva os rompimentos da base ao que ela achou, numa transação:
 * - o rompimento novo abre, com o evento e a pendência na fila de risco e compliance;
 * - o que continua atualiza o número e a última data; se a exceção venceu, volta para a fila;
 * - o que sumiu fecha como resolvido, e a pendência dele fecha junto.
 */
export async function applyRun(params: {
  fundId: string;
  classId: string | null;
  scopeKey: string;
  basis: string;
  profile: string;
  date: string;
  baseDate: string;
  netAssets: number;
  methodVersion: string;
  rules: unknown;
  result: unknown;
  breachCount: number;
  blockingCount: number;
  plan: BreachPlan;
  /** "FUNDO › Subclasse" ou "FUNDO (fundo inteiro)". */
  subjectLabel: string;
  dueDates: { bloqueante: string; alerta: string };
  by: string | null;
  now: Date;
}) {
  const { plan, now, by } = params;
  const workItem = (breachId: string, check: AssessedCheck, runId: string) => ({
    origin: QUEUE_ORIGIN,
    kind: check.severity === 'bloqueante' ? 'rompimento_bloqueante' : 'rompimento_alerta',
    title: `Fora do limite: ${check.name}`,
    description: `${params.subjectLabel}, carteira de ${br(params.baseDate)}. Abra o rompimento em Gestão › Controle › Enquadramento.`,
    // O risco e o compliance deixaram de ser área (26/11/2026): o enquadramento é do Backoffice.
    areaSlug: 'backoffice',
    priority: check.severity === 'bloqueante' ? ('HIGH' as const) : ('MEDIUM' as const),
    dueDate: params.dueDates[check.severity],
    subjectType: 'rompimento',
    subjectId: breachId,
    subjectLabel: `${params.subjectLabel}: ${check.name}`,
    fundId: params.fundId,
    details: {
      rompimento_id: breachId,
      regra: check.name,
      limite: check.limitPct,
      valor: check.actual,
      severidade: check.severity,
    },
    sourceRef: { execucao_id: runId },
    dedupeKey: `rompimento:${breachId}`,
  });

  return prisma.$transaction(async (tx) => {
    const run = await tx.complianceRun.create({
      data: {
        fundId: params.fundId,
        classId: params.classId,
        scopeKey: params.scopeKey,
        basis: params.basis,
        profile: params.profile,
        date: day(params.date),
        baseDate: day(params.baseDate),
        netAssets: params.netAssets,
        methodVersion: params.methodVersion,
        rules: toJson(params.rules),
        result: toJson(params.result),
        breachCount: params.breachCount,
        blockingCount: params.blockingCount,
        runBy: by,
      },
      select: { id: true },
    });

    for (const check of plan.open) {
      const created = await tx.complianceBreach.create({
        data: {
          ...breachValues(check, run.id),
          fundId: params.fundId,
          classId: params.classId,
          scopeKey: params.scopeKey,
          ruleKey: check.ruleKey,
          firstDate: day(params.baseDate),
          lastDate: day(params.baseDate),
          events: { create: { kind: 'aberto', actorId: by, at: now } },
        },
        select: { id: true },
      });
      await openWorkItem(tx, workItem(created.id, check, run.id), by, now);
    }

    for (const { id, check, expired } of plan.keep) {
      const existing = await tx.complianceBreach.findUniqueOrThrow({ where: { id } });
      const before = Number(existing.actual);
      await tx.complianceBreach.update({
        where: { id },
        data: {
          ...breachValues(check, run.id),
          lastDate:
            iso(existing.lastDate) > params.baseDate ? existing.lastDate : day(params.baseDate),
          ...(expired ? { status: 'aberto' } : {}),
        },
      });
      if (before !== check.actual) {
        await tx.complianceBreachEvent.create({
          data: {
            breachId: id,
            kind: 'atualizado',
            note: `O número mudou na carteira de ${br(params.baseDate)}.`,
            data: toJson({ de: before, para: check.actual }),
            actorId: by,
            at: now,
          },
        });
      }
      if (expired) {
        await tx.complianceBreachEvent.create({
          data: {
            breachId: id,
            kind: 'excecao_vencida',
            note: 'A exceção venceu e a regra continua fora do limite.',
            actorId: by,
            at: now,
          },
        });
        await openWorkItem(tx, workItem(id, check, run.id), by, now);
      }
    }

    for (const id of plan.resolve) {
      await tx.complianceBreach.update({
        where: { id },
        data: {
          status: 'resolvido',
          closedAt: now,
          closedBy: by,
          closeNote: `Voltou ao limite na carteira de ${br(params.baseDate)}.`,
          lastRunId: run.id,
        },
      });
      await tx.complianceBreachEvent.create({
        data: {
          breachId: id,
          kind: 'resolvido',
          note: 'A regra voltou ao limite, ou deixou de valer.',
          actorId: by,
          at: now,
        },
      });
      await closeWorkItems(tx, {
        origin: QUEUE_ORIGIN,
        subjectId: id,
        status: 'RESOLVED',
        comment: 'A regra voltou ao limite na avaliação seguinte.',
        actorId: by,
        now,
      });
    }
    return { runId: run.id };
  });
}

/**
 * Fecha os rompimentos das bases que deixaram de ser avaliadas (o fundo passou de "cada subclasse"
 * a "fundo inteiro", ou a subclasse foi encerrada): ninguém mais os mede, então não ficam abertos.
 */
export async function closeOrphanBreaches(validScopeKeys: string[], by: string | null, now: Date) {
  const orphans = await prisma.complianceBreach.findMany({
    where: { status: { in: ['aberto', 'excecao'] }, scopeKey: { notIn: validScopeKeys } },
    select: { id: true },
  });
  if (orphans.length === 0) return 0;
  await prisma.$transaction(async (tx) => {
    for (const { id } of orphans) {
      await tx.complianceBreach.update({
        where: { id },
        data: {
          status: 'resolvido',
          closedAt: now,
          closedBy: by,
          closeNote:
            'A base deixou de ser avaliada (mudou a configuração do fundo ou a subclasse foi encerrada).',
        },
      });
      await tx.complianceBreachEvent.create({
        data: {
          breachId: id,
          kind: 'resolvido',
          note: 'A base deixou de ser avaliada.',
          actorId: by,
          at: now,
        },
      });
      await closeWorkItems(tx, {
        origin: QUEUE_ORIGIN,
        subjectId: id,
        status: 'CANCELED',
        comment: 'A base deixou de ser avaliada.',
        actorId: by,
        now,
      });
    }
  });
  return orphans.length;
}

/** A última execução de cada base. */
export async function lastRuns() {
  const rows = await prisma.complianceRun.findMany({
    orderBy: { runAt: 'desc' },
    distinct: ['scopeKey'],
  });
  return new Map(rows.map((r) => [r.scopeKey, r]));
}

/** `fundIds` restringe aos fundos do escopo da pessoa (escopo por gestora); ausente = todos. */
export async function listBreaches(filter: {
  status?: string;
  fundId?: string;
  fundIds?: readonly string[];
}) {
  const byFund = [
    ...(filter.fundId ? [{ fundId: filter.fundId }] : []),
    ...(filter.fundIds ? [{ fundId: { in: [...filter.fundIds] } }] : []),
  ];
  return prisma.complianceBreach.findMany({
    where: {
      ...(filter.status ? { status: filter.status } : {}),
      ...(byFund.length > 0 ? { AND: byFund } : {}),
    },
    orderBy: [{ status: 'asc' }, { severity: 'desc' }, { firstDate: 'asc' }],
    take: 500,
  });
}

export async function findBreach(id: string) {
  return prisma.complianceBreach.findUnique({
    where: { id },
    include: { events: { orderBy: { at: 'desc' } } },
  });
}

export async function addEvent(
  id: string,
  kind: string,
  note: string | null,
  data: unknown,
  by: string | null,
  now: Date,
) {
  await prisma.complianceBreachEvent.create({
    data: { breachId: id, kind, note, data: toJson(data), actorId: by, at: now },
  });
}

/** Concede a exceção aprovada: o rompimento sai da fila até a validade, e continua contado. */
export async function grantException(params: {
  id: string;
  until: string;
  note: string;
  requestedBy: string;
  approvedBy: string;
  now: Date;
}) {
  await prisma.$transaction(async (tx) => {
    await tx.complianceBreach.update({
      where: { id: params.id },
      data: {
        status: 'excecao',
        exceptionUntil: day(params.until),
        exceptionNote: params.note,
        exceptionBy: params.requestedBy,
      },
    });
    await tx.complianceBreachEvent.create({
      data: {
        breachId: params.id,
        kind: 'excecao_aprovada',
        note: params.note,
        data: toJson({ valida_ate: params.until, pedida_por: params.requestedBy }),
        actorId: params.approvedBy,
        at: params.now,
      },
    });
    await closeWorkItems(tx, {
      origin: QUEUE_ORIGIN,
      subjectId: params.id,
      status: 'RESOLVED',
      comment: `Exceção aprovada, válida até ${br(params.until)}.`,
      actorId: params.approvedBy,
      now: params.now,
    });
  });
}
