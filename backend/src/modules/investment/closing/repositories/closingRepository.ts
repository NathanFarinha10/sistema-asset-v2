import { prisma } from '@shared/database/prisma';

/**
 * O que o Dia da operação lê, só leitura e sem importar outros módulos: as carteiras do
 * administrador (com o arquivo de origem), o cadastro, o livro e a cota gerencial.
 */

const iso = (date: Date): string => date.toISOString().slice(0, 10);
const day = (value: string): Date => new Date(`${value}T00:00:00.000Z`);
const num = (value: { toString(): string } | null): number | null =>
  value === null ? null : Number(value.toString());

/** Cada classe já vista até a data, com a última data de carteira. */
export async function knownClasses(upTo: string) {
  const rows = await prisma.adminPosition.findMany({
    where: {
      classId: { not: null },
      fundId: { not: null },
      knownTo: null,
      positionDate: { lte: day(upTo) },
    },
    orderBy: [{ classId: 'asc' }, { positionDate: 'desc' }],
    distinct: ['classId'],
    select: { fundId: true, classId: true, positionDate: true },
  });
  return rows.flatMap((r) =>
    r.classId && r.fundId
      ? [{ fundId: r.fundId, classId: r.classId, lastDate: iso(r.positionDate) }]
      : [],
  );
}

/**
 * A última execução de cada controle por fundo, lida das tabelas deles (sem importar os
 * módulos), e os rompimentos de enquadramento abertos. No Enquadramento, cada base (classe ou
 * fundo inteiro) tem a sua execução: vale a mais atrasada das bases do fundo.
 */
export async function controlRuns(fundIds: string[]) {
  const where = { fundId: { in: fundIds } };
  const [compliance, liquidity, risk, breaches] = await Promise.all([
    prisma.complianceRun.findMany({
      where,
      orderBy: { runAt: 'desc' },
      distinct: ['scopeKey'],
      select: { fundId: true, baseDate: true, runAt: true, result: true },
    }),
    prisma.liquidityRun.findMany({
      where,
      orderBy: { runAt: 'desc' },
      distinct: ['fundId'],
      select: { fundId: true, baseDate: true, runAt: true, inputs: true, underPressure: true },
    }),
    prisma.riskRun.findMany({
      where,
      orderBy: { runAt: 'desc' },
      distinct: ['fundId'],
      select: { fundId: true, baseDate: true, runAt: true, inputs: true },
    }),
    prisma.complianceBreach.groupBy({
      by: ['fundId', 'severity'],
      where: { ...where, status: 'aberto' },
      _count: { _all: true },
    }),
  ]);
  const triggerOf = (json: unknown) => {
    const value = (json as { disparo?: unknown } | null)?.disparo;
    return typeof value === 'string' ? value : 'manual';
  };
  const complianceByFund = new Map<string, { baseDate: string; runAt: string; trigger: string }>();
  for (const r of compliance) {
    const current = complianceByFund.get(r.fundId);
    const entry = {
      baseDate: iso(r.baseDate),
      runAt: r.runAt.toISOString(),
      trigger: triggerOf(r.result),
    };
    if (!current || entry.baseDate < current.baseDate) complianceByFund.set(r.fundId, entry);
  }
  return {
    compliance: complianceByFund,
    liquidity: new Map(
      liquidity.map((r) => [
        r.fundId,
        {
          baseDate: iso(r.baseDate),
          runAt: r.runAt.toISOString(),
          trigger: triggerOf(r.inputs),
          underPressure: r.underPressure,
        },
      ]),
    ),
    risk: new Map(
      risk.map((r) => [
        r.fundId,
        { baseDate: iso(r.baseDate), runAt: r.runAt.toISOString(), trigger: triggerOf(r.inputs) },
      ]),
    ),
    breaches: breaches.map((b) => ({
      fundId: b.fundId,
      severity: b.severity,
      count: b._count._all,
    })),
  };
}

/** As carteiras vigentes da data, com o arquivo que as trouxe. */
export async function positionsOfDay(date: string) {
  const rows = await prisma.adminPosition.findMany({
    where: { classId: { not: null }, knownTo: null, positionDate: day(date) },
    orderBy: { knownFrom: 'asc' },
    select: {
      id: true,
      classId: true,
      source: true,
      reconstruction: true,
      netAssets: true,
      quotaValue: true,
      reconciled: true,
      status: true,
      run: { select: { file: { select: { originalName: true, receivedAt: true } } } },
    },
  });
  // Duas fontes no mesmo dia: vale a conhecida por último.
  const byClass = new Map<string, (typeof rows)[number]>();
  for (const r of rows) if (r.classId) byClass.set(r.classId, r);
  return [...byClass.values()].map((r) => ({
    id: r.id,
    classId: r.classId as string,
    source: r.source,
    reconstruction: r.reconstruction,
    netAssets: Number(r.netAssets.toString()),
    quotaValue: num(r.quotaValue),
    reconciled: r.reconciled,
    status: r.status,
    fileName: r.run.file.originalName,
    receivedAt: r.run.file.receivedAt,
  }));
}

export async function lastSystemDate(): Promise<string | null> {
  const row = await prisma.adminPosition.findFirst({
    where: { knownTo: null },
    orderBy: { positionDate: 'desc' },
    select: { positionDate: true },
  });
  return row ? iso(row.positionDate) : null;
}

export async function names(fundIds: string[], classIds: string[]) {
  const [funds, classes] = await Promise.all([
    prisma.fundVersion.findMany({
      where: { fundId: { in: fundIds }, knownTo: null, validTo: null },
      select: { fundId: true, name: true },
    }),
    prisma.fundClassVersion.findMany({
      where: { classId: { in: classIds }, knownTo: null },
      orderBy: { validFrom: 'desc' },
      select: { classId: true, name: true, validTo: true },
    }),
  ]);
  const classNames = new Map<string, string>();
  const closedOn = new Map<string, string>();
  for (const c of classes) {
    if (classNames.has(c.classId)) continue;
    classNames.set(c.classId, c.name);
    if (c.validTo) closedOn.set(c.classId, iso(c.validTo));
  }
  return {
    funds: new Map(funds.map((f) => [f.fundId, f.name])),
    classes: classNames,
    closedOn,
  };
}

/** As classes com livro aberto e o cálculo mais recente da cota gerencial no dia. */
export async function books(date: string) {
  const [cutoffs, valuations] = await Promise.all([
    prisma.ledgerCutoff.findMany({ select: { classId: true, cutoffDate: true } }),
    prisma.ledgerValuation.findMany({
      where: { valuationDate: day(date) },
      orderBy: [{ classId: 'asc' }, { runAt: 'desc' }],
      distinct: ['classId'],
      select: {
        classId: true,
        status: true,
        quotaValue: true,
        officialQuotaValue: true,
        differenceBps: true,
        netAssets: true,
        officialNetAssets: true,
        runAt: true,
      },
    }),
  ]);
  return {
    withBook: new Map(cutoffs.map((c) => [c.classId, iso(c.cutoffDate)])),
    valuations: new Map(
      valuations.map((v) => [
        v.classId,
        {
          status: v.status,
          quotaValue: num(v.quotaValue),
          officialQuotaValue: num(v.officialQuotaValue),
          differenceBps: num(v.differenceBps),
          netAssets: Number(v.netAssets.toString()),
          officialNetAssets: num(v.officialNetAssets),
          runAt: v.runAt,
        },
      ]),
    ),
  };
}

/** As liquidações do dia no livro: lançamentos com liquidação na data, não estornados. */
export async function settlements(date: string) {
  const rows = await prisma.ledgerEntry.findMany({
    where: {
      settlementDate: day(date),
      kind: { in: ['compra', 'venda', 'aplicacao', 'resgate', 'liquidacao'] },
      reversedBy: null,
    },
    orderBy: { recordedAt: 'asc' },
    select: {
      id: true,
      classId: true,
      kind: true,
      tradeDate: true,
      description: true,
      legs: { select: { account: true, amount: true } },
    },
  });
  return rows.map((r) => ({
    id: r.id,
    classId: r.classId,
    kind: r.kind,
    tradeDate: iso(r.tradeDate),
    description: r.description,
    cash: r.legs
      .filter((l) => l.account === 'caixa')
      .reduce((s, l) => s + Number(l.amount.toString()), 0),
  }));
}
