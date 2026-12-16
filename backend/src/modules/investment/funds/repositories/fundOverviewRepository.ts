import { asOfWhere, type AsOf } from '@shared/database/bitemporal';
import { prisma } from '@shared/database/prisma';
import type { PositionEventKind } from '@shared/domain/positionEvents';
import type { QuotaEvent, QuotaEventKind } from '@shared/domain/quotaEvents';

export { quotaSeries } from '@shared/database/classQuotaSeries';

import type { ClassPosition } from '../utils/fundSummary';
import type { CostHistory } from '../utils/linesCost';

/**
 * O que a Operação mostra de cada fundo, lido das tabelas do cadastro, da ingestão (ABOR), só leitura e sem importar esses módulos. Tudo "vigente em `validAt`, como sabíamos em
 * `knownAt`" (ADR 0004).
 */

const iso = (date: Date): string => date.toISOString().slice(0, 10);
const day = (value: string): Date => new Date(`${value}T00:00:00.000Z`);

const knownAtFilter = (knownAt: Date) => ({
  knownFrom: { lte: knownAt },
  OR: [{ knownTo: null }, { knownTo: { gt: knownAt } }],
});

const positionSelect = {
  id: true,
  classId: true,
  positionDate: true,
  source: true,
  reconstruction: true,
  netAssets: true,
  quotaValue: true,
  quotaCount: true,
  reconciled: true,
} as const;

type PositionRow = {
  id: string;
  classId: string | null;
  positionDate: Date;
  source: string;
  reconstruction: boolean;
  netAssets: { toString(): string };
  quotaValue: { toString(): string };
  quotaCount: { toString(): string };
  reconciled: boolean;
};

const toPosition = (row: PositionRow): ClassPosition => ({
  positionId: row.id,
  date: iso(row.positionDate),
  source: row.source,
  reconstruction: row.reconstruction,
  netAssets: Number(row.netAssets.toString()),
  quotaValue: Number(row.quotaValue.toString()),
  quotaCount: Number(row.quotaCount.toString()),
  reconciled: row.reconciled,
});

export interface FundRow {
  id: string;
  cnpj: string;
  name: string;
  /** O tipo ANBIMA do cadastro (vale sobre o do arquivo, §24). */
  anbimaTypeCode: string | null;
  managerName: string | null;
  administratorName: string | null;
  classes: { id: string; name: string; kind: string; closed: boolean }[];
}

/** Os fundos do cadastro na data, com as subclasses que existiam até ela. */
export async function funds(asOf: AsOf, fundId?: string): Promise<FundRow[]> {
  const byFund = fundId ? { fundId } : {};
  const [versions, classes] = await Promise.all([
    prisma.fundVersion.findMany({
      where: { ...asOfWhere(asOf), ...byFund },
      include: { fund: { select: { cnpj: true } } },
      orderBy: { name: 'asc' },
    }),
    prisma.fundClass.findMany({
      where: byFund,
      include: {
        versions: {
          where: { validFrom: { lte: asOf.validAt }, ...knownAtFilter(asOf.knownAt) },
          orderBy: { validFrom: 'desc' },
          take: 1,
        },
      },
    }),
  ]);
  return versions.map((version) => ({
    id: version.fundId,
    cnpj: version.fund.cnpj,
    name: version.name,
    anbimaTypeCode: version.anbimaTypeCode,
    managerName: version.managerName,
    administratorName: version.administratorName,
    classes: classes
      .filter((c) => c.fundId === version.fundId && c.versions[0])
      .map((c) => ({
        id: c.id,
        name: c.versions[0].name,
        kind: c.versions[0].kind,
        closed: c.versions[0].validTo !== null && c.versions[0].validTo <= asOf.validAt,
      })),
  }));
}

/** A carteira mais recente de cada subclasse até o dia (de qualquer fonte, ou só das listadas). */
export async function latestPositions(
  classIds: string[],
  upTo: string,
  knownAt: Date,
  sources?: string[],
): Promise<Map<string, ClassPosition>> {
  if (classIds.length === 0) return new Map();
  const rows = await prisma.adminPosition.findMany({
    where: {
      classId: { in: classIds },
      positionDate: { lte: day(upTo) },
      ...(sources ? { source: { in: sources } } : {}),
      ...knownAtFilter(knownAt),
    },
    orderBy: [{ classId: 'asc' }, { positionDate: 'desc' }, { knownFrom: 'desc' }],
    distinct: ['classId'],
    select: positionSelect,
  });
  return new Map(rows.flatMap((row) => (row.classId ? [[row.classId, toPosition(row)]] : [])));
}

/** As últimas carteiras de uma subclasse até o dia, de todas as fontes (o histórico curto). */
export async function recentPositions(
  classId: string,
  upTo: string,
  knownAt: Date,
  limit: number,
): Promise<ClassPosition[]> {
  const rows = await prisma.adminPosition.findMany({
    where: { classId, positionDate: { lte: day(upTo) }, ...knownAtFilter(knownAt) },
    orderBy: [{ positionDate: 'desc' }, { source: 'asc' }],
    take: limit,
    select: positionSelect,
  });
  return rows.map(toPosition);
}

/** Quantas linhas de ativo cada carteira tem (a subclasse que carrega a carteira tem linhas). */
export async function lineCounts(positionIds: string[]): Promise<Map<string, number>> {
  if (positionIds.length === 0) return new Map();
  const rows = await prisma.adminPositionLine.groupBy({
    by: ['positionId'],
    where: { positionId: { in: positionIds } },
    _count: { _all: true },
  });
  return new Map(rows.map((row) => [row.positionId, row._count._all]));
}

/**
 * Os eventos de cota das subclasses como sabíamos em `knownAt`: lançados até lá e não anulados
 * até lá (a tabela de eventos é a do módulo Eventos; aqui só se lê).
 */
export async function quotaEvents(
  classIds: string[],
  knownAt: Date,
): Promise<Map<string, QuotaEvent[]>> {
  if (classIds.length === 0) return new Map();
  const rows = await prisma.fundQuotaEvent.findMany({
    where: {
      classId: { in: classIds },
      createdAt: { lte: knownAt },
      OR: [{ annulledAt: null }, { annulledAt: { gt: knownAt } }],
    },
    orderBy: { date: 'asc' },
    select: { classId: true, date: true, kind: true, amount: true, perQuota: true, factor: true },
  });
  const num = (value: { toString(): string } | null) =>
    value === null ? null : Number(value.toString());
  const map = new Map<string, QuotaEvent[]>();
  for (const row of rows) {
    const list = map.get(row.classId) ?? [];
    list.push({
      date: iso(row.date),
      kind: row.kind as QuotaEventKind,
      amount: num(row.amount),
      perQuota: num(row.perQuota),
      factor: num(row.factor),
    });
    map.set(row.classId, list);
  }
  return map;
}

/* ------------------------------------ análise ------------------------------------ */

/** As linhas e as provisões de uma carteira, para a Análise da subclasse. */
export async function positionContent(positionId: string) {
  const [position, lines, provisions] = await Promise.all([
    prisma.adminPosition.findUnique({
      where: { id: positionId },
      select: { fundTypeCode: true },
    }),
    prisma.adminPositionLine.findMany({
      where: { positionId },
      orderBy: { lineOrder: 'asc' },
      select: {
        lineOrder: true,
        block: true,
        code: true,
        isin: true,
        quantity: true,
        unitPrice: true,
        description: true,
        issuerCnpj: true,
        indexer: true,
        maturity: true,
        marketValue: true,
        notional: true,
        operation: true,
        provisionPct: true,
        riskLevel: true,
        instrumentId: true,
        fields: true,
      },
    }),
    prisma.adminPositionProvision.findMany({
      where: { positionId },
      orderBy: { provisionOrder: 'asc' },
      select: { code: true, direction: true, date: true, value: true },
    }),
  ]);
  return {
    fundTypeCode: position?.fundTypeCode ?? null,
    lines: lines.map((l) => ({
      order: l.lineOrder,
      block: l.block,
      code: l.code,
      isin: l.isin,
      quantity: l.quantity === null ? null : Number(l.quantity.toString()),
      unitPrice: l.unitPrice === null ? null : Number(l.unitPrice.toString()),
      description: l.description,
      issuerCnpj: l.issuerCnpj,
      indexer: l.indexer,
      maturity: l.maturity ? iso(l.maturity) : null,
      marketValue: Number(l.marketValue.toString()),
      notional: Number(l.notional.toString()),
      operation: l.operation,
      provisionPct: l.provisionPct === null ? null : Number(l.provisionPct.toString()),
      riskLevel: l.riskLevel,
      instrumentId: l.instrumentId,
      fields: (l.fields ?? {}) as Record<string, unknown>,
    })),
    provisions: provisions.map((p) => ({
      code: p.code,
      direction: p.direction,
      date: p.date ? iso(p.date) : null,
      value: p.value === null ? 0 : Number(p.value.toString()),
    })),
  };
}

/** Os campos da ficha do instrumento que a Análise lê (devedor, gestor, segmento, empreendimento…). */
const ANALYSIS_PROFILE_FIELDS = [
  'devedor',
  'devedor_cnpj',
  'rating_nota',
  'gestor',
  'segmento',
  'empreendimento',
  'tipo_unidade',
  'area_total',
  'cidade',
] as const;

/**
 * A categoria, o emissor e a ficha de cada instrumento do cadastro (o que vale hoje). Sem devedor
 * na ficha, vale o da última data-base do contrato de crédito (CCI), que já está carregado.
 */
export async function instrumentInfos(ids: (string | null)[]) {
  const wanted = [...new Set(ids.filter((v): v is string => Boolean(v)))];
  const map = new Map<
    string,
    { category: string; issuerCnpj: string | null; profile: Record<string, unknown> }
  >();
  if (wanted.length === 0) return map;
  const [rows, profiles, facts] = await Promise.all([
    prisma.instrumentVersion.findMany({
      where: { instrumentId: { in: wanted }, knownTo: null },
      orderBy: { validFrom: 'asc' },
      select: { instrumentId: true, category: true, issuerCnpj: true },
    }),
    prisma.instrumentProfile.findMany({
      where: { instrumentId: { in: wanted }, knownTo: null },
      orderBy: { validFrom: 'asc' },
      select: { instrumentId: true, fields: true },
    }),
    prisma.creditContractFact.findMany({
      where: { instrumentId: { in: wanted }, knownTo: null, debtorName: { not: null } },
      orderBy: { dataBase: 'asc' },
      select: { instrumentId: true, debtorName: true },
    }),
  ]);
  const profileOf = new Map<string, Record<string, unknown>>();
  for (const p of profiles) {
    const fields = (p.fields ?? {}) as Record<string, unknown>;
    const picked: Record<string, unknown> = {};
    for (const key of ANALYSIS_PROFILE_FIELDS) {
      if (fields[key] !== undefined && fields[key] !== null && fields[key] !== '') {
        picked[key] = fields[key];
      }
    }
    profileOf.set(p.instrumentId, picked);
  }
  for (const f of facts) {
    const picked = profileOf.get(f.instrumentId) ?? {};
    if (!picked.devedor && f.debtorName) picked.devedor = f.debtorName;
    profileOf.set(f.instrumentId, picked);
  }
  for (const r of rows) {
    map.set(r.instrumentId, {
      category: r.category,
      issuerCnpj: r.issuerCnpj,
      profile: profileOf.get(r.instrumentId) ?? {},
    });
  }
  return map;
}

/** O nome de cada emissor pelo CNPJ, como o cadastro o chama hoje. */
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

/* ------------------------------------ carteira do dia ------------------------------------ */

const decimalOrNull = (value: { toString(): string } | null) =>
  value === null ? null : Number(value.toString());

/** O cabeçalho de uma carteira: totais, cota e de quem ela é. */
export async function positionHeader(positionId: string) {
  const row = await prisma.adminPosition.findUnique({
    where: { id: positionId },
    select: {
      id: true,
      fundId: true,
      classId: true,
      positionDate: true,
      source: true,
      netAssets: true,
      totalAssets: true,
      receivables: true,
      payables: true,
      quotaValue: true,
      quotaCount: true,
      reconciled: true,
    },
  });
  if (!row) return null;
  return {
    id: row.id,
    fundId: row.fundId,
    classId: row.classId,
    date: iso(row.positionDate),
    source: row.source,
    netAssets: Number(row.netAssets.toString()),
    totalAssets: Number(row.totalAssets.toString()),
    receivables: decimalOrNull(row.receivables),
    payables: decimalOrNull(row.payables),
    quotaValue: Number(row.quotaValue.toString()),
    quotaCount: Number(row.quotaCount.toString()),
    reconciled: row.reconciled,
  };
}

/** A carteira anterior da mesma subclasse, de qualquer fonte, como sabíamos em `knownAt`. */
export async function previousPosition(classId: string, before: string, knownAt: Date) {
  const row = await prisma.adminPosition.findFirst({
    where: { classId, positionDate: { lt: day(before) }, ...knownAtFilter(knownAt) },
    orderBy: [{ positionDate: 'desc' }, { knownFrom: 'desc' }],
    select: { id: true, positionDate: true, netAssets: true },
  });
  return row
    ? { id: row.id, date: iso(row.positionDate), netAssets: Number(row.netAssets.toString()) }
    : null;
}

/* ---------------------------- custo médio histórico da posição ---------------------------- */

/** Lê um campo numérico do bloco do XML, que vem como texto (vírgula ou ponto decimal). */
const numberField = (fields: unknown, key: string): number | null => {
  const value = (fields as Record<string, unknown> | null)?.[key];
  if (value === null || value === undefined || value === '') return null;
  const n = Number(String(value).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

/**
 * O que o custo médio precisa do histórico da subclasse até o dia da carteira: as linhas da primeira
 * carteira em que cada ativo aparece, e as movimentações e os eventos que o analista decidiu, como
 * sabíamos em `knownAt`. A movimentação ou o evento anulado depois de `knownAt` ainda valia.
 */
export async function costHistory(params: {
  classId: string;
  upTo: string;
  knownAt: Date;
  instrumentIds: string[];
  /** CNPJ dos fundos investidos cujas cotas não têm instrumento gravado nas carteiras antigas. */
  quotaCnpjs: string[];
}): Promise<CostHistory> {
  const { classId, upTo, knownAt, instrumentIds, quotaCnpjs } = params;
  if (instrumentIds.length === 0 && quotaCnpjs.length === 0) {
    return { anchors: [], baselines: [], movements: [], events: [] };
  }
  const lineFilter = {
    OR: [
      ...(instrumentIds.length > 0 ? [{ instrumentId: { in: instrumentIds } }] : []),
      ...(quotaCnpjs.length > 0
        ? [{ instrumentId: null, block: 'cotas', issuerCnpj: { in: quotaCnpjs } }]
        : []),
    ],
  };
  const positionFilter = {
    classId,
    positionDate: { lte: day(upTo) },
    ...knownAtFilter(knownAt),
  };
  const stillValid = { OR: [{ annulledAt: null }, { annulledAt: { gt: knownAt } }] };

  const [anchors, firsts, movements, events] = await Promise.all([
    // O preço médio que o analista informou (o último vigente vale; a anulação posterior ainda não valia).
    prisma.positionCostAnchor.findMany({
      where: {
        classId,
        instrumentId: { in: instrumentIds },
        anchorDate: { lte: day(upTo) },
        recordedAt: { lte: knownAt },
        ...stillValid,
      },
      orderBy: [{ anchorDate: 'asc' }, { recordedAt: 'asc' }],
      select: { instrumentId: true, anchorDate: true, quantity: true, averagePrice: true },
    }),
    // A primeira carteira de cada ativo (a oficial, se há duas no mesmo dia).
    prisma.adminPositionLine.findMany({
      where: { position: positionFilter, ...lineFilter },
      orderBy: [{ position: { positionDate: 'asc' } }, { position: { source: 'desc' } }],
      distinct: ['instrumentId', 'issuerCnpj'],
      select: { positionId: true, instrumentId: true, issuerCnpj: true },
    }),
    prisma.fundMovement.findMany({
      where: {
        classId,
        instrumentId: { in: instrumentIds },
        movementDate: { lte: day(upTo) },
        recordedAt: { lte: knownAt },
        ...stillValid,
      },
      orderBy: [{ movementDate: 'asc' }, { recordedAt: 'asc' }],
      select: {
        instrumentId: true,
        movementDate: true,
        kind: true,
        quantity: true,
        unitPrice: true,
      },
    }),
    prisma.positionEvent.findMany({
      where: {
        classId,
        instrumentId: { in: instrumentIds },
        eventDate: { lte: day(upTo) },
        recordedAt: { lte: knownAt },
        ...stillValid,
      },
      orderBy: [{ eventDate: 'asc' }, { recordedAt: 'asc' }],
      select: {
        instrumentId: true,
        eventDate: true,
        kind: true,
        quantityBefore: true,
        quantityAfter: true,
      },
    }),
  ]);

  const baselineLines =
    firsts.length === 0
      ? []
      : await prisma.adminPositionLine.findMany({
          where: {
            positionId: { in: [...new Set(firsts.map((f) => f.positionId))] },
            ...lineFilter,
          },
          select: {
            positionId: true,
            position: { select: { positionDate: true } },
            instrumentId: true,
            issuerCnpj: true,
            quantity: true,
            unitPrice: true,
            fields: true,
          },
        });
  // Só as linhas da primeira carteira de cada par ativo + CNPJ.
  const firstOf = new Map(firsts.map((f) => [`${f.instrumentId}|${f.issuerCnpj}`, f.positionId]));

  return {
    anchors: anchors.map((a) => ({
      instrumentId: a.instrumentId,
      date: iso(a.anchorDate),
      quantity: Number(a.quantity.toString()),
      averagePrice: Number(a.averagePrice.toString()),
    })),
    baselines: baselineLines
      .filter((l) => firstOf.get(`${l.instrumentId}|${l.issuerCnpj}`) === l.positionId)
      .map((l) => ({
        date: iso(l.position.positionDate),
        instrumentId: l.instrumentId,
        issuerCnpj: l.issuerCnpj,
        quantity: decimalOrNull(l.quantity),
        unitPrice: decimalOrNull(l.unitPrice),
        purchasePrice: numberField(l.fields, 'pucompra'),
      })),
    movements: movements.map((m) => ({
      instrumentId: m.instrumentId,
      date: iso(m.movementDate),
      kind: m.kind === 'venda' ? ('venda' as const) : ('compra' as const),
      quantity: Number(m.quantity.toString()),
      unitPrice: decimalOrNull(m.unitPrice),
    })),
    events: events.map((e) => ({
      instrumentId: e.instrumentId,
      date: iso(e.eventDate),
      kind: e.kind as PositionEventKind,
      quantityBefore: Number(e.quantityBefore.toString()),
      quantityAfter: Number(e.quantityAfter.toString()),
    })),
  };
}

/* ------------------------------- identificação de provisão ------------------------------- */

/** O fundo existe no cadastro? */
export async function fundExists(fundId: string): Promise<boolean> {
  return (await prisma.fund.count({ where: { id: fundId } })) > 0;
}

/** As identificações de agora dos códigos de provisão do fundo: código → identificação. */
export async function provisionAliases(fundId: string): Promise<Map<string, string>> {
  const rows = await prisma.fundProvisionAlias.findMany({
    where: { fundId, endedAt: null },
    select: { code: true, alias: true },
  });
  return new Map(rows.map((r) => [r.code, r.alias]));
}

/**
 * Dá, troca ou limpa a identificação de um código do fundo. A identificação de agora é fechado e, se houver
 * um novo, aberto no lugar, na mesma transação: a história fica (quem deu o nome, quando e quem
 * o trocou). Identificação igual à de agora não escreve nada.
 */
export async function setProvisionAlias(input: {
  fundId: string;
  code: string;
  alias: string | null;
  by: string | null;
  now: Date;
}): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const open = await tx.fundProvisionAlias.findMany({
      where: { fundId: input.fundId, code: input.code, endedAt: null },
      select: { id: true, alias: true },
    });
    if (open.length === 1 && open[0].alias === input.alias) return;
    if (open.length === 0 && input.alias === null) return;
    if (open.length > 0) {
      await tx.fundProvisionAlias.updateMany({
        where: { id: { in: open.map((o) => o.id) } },
        data: { endedAt: input.now, endedBy: input.by },
      });
    }
    if (input.alias !== null) {
      await tx.fundProvisionAlias.create({
        data: {
          fundId: input.fundId,
          code: input.code,
          alias: input.alias,
          createdBy: input.by,
          createdAt: input.now,
        },
      });
    }
  });
}

/* ------------------------------ comparação, taxas e provisões ------------------------------ */

/** A carteira (subclasse e data) de um id, para saber de quem é. */
export async function positionOwner(positionId: string) {
  const row = await prisma.adminPosition.findUnique({
    where: { id: positionId },
    select: { fundId: true, classId: true },
  });
  return row;
}

/** A subclasse pertence ao fundo? */
export async function classBelongsToFund(classId: string, fundId: string): Promise<boolean> {
  const row = await prisma.fundClass.findUnique({
    where: { id: classId },
    select: { fundId: true },
  });
  return row?.fundId === fundId;
}

const percent = (value: { toString(): string } | null): number | null =>
  value === null ? null : Number(value.toString());

/**
 * As taxas vigentes da subclasse em `asOf` (% ao ano): as da subclasse valem sobre as do fundo, campo a
 * campo (ficha efetiva, pacote pagina-fundo, regra 4).
 */
export async function classFees(classId: string, fundId: string, asOf: AsOf) {
  const [fundVersion, classVersion] = await Promise.all([
    prisma.fundVersion.findFirst({
      where: { ...asOfWhere(asOf), fundId },
      select: { administrationFee: true, managementFee: true, custodyFee: true },
    }),
    prisma.fundClassVersion.findFirst({
      where: { classId, validFrom: { lte: asOf.validAt }, ...knownAtFilter(asOf.knownAt) },
      orderBy: { validFrom: 'desc' },
      select: { administrationFee: true, managementFee: true, custodyFee: true },
    }),
  ]);
  const pick = (own: { toString(): string } | null | undefined, fund: typeof own) =>
    percent(own ?? null) ?? percent(fund ?? null);
  return {
    administrationPct: pick(classVersion?.administrationFee, fundVersion?.administrationFee),
    managementPct: pick(classVersion?.managementFee, fundVersion?.managementFee),
    custodyPct: pick(classVersion?.custodyFee, fundVersion?.custodyFee),
  };
}

/**
 * O PL da subclasse em cada dia com carteira entre `from` e `to` (inclusive), de qualquer fonte, com
 * a versão mais recente conhecida de cada dia.
 */
export async function classNetAssetsByDay(
  classId: string,
  from: string,
  to: string,
  knownAt: Date,
): Promise<{ date: string; netAssets: number }[]> {
  const rows = await prisma.adminPosition.findMany({
    where: {
      classId,
      positionDate: { gte: day(from), lte: day(to) },
      ...knownAtFilter(knownAt),
    },
    orderBy: [{ positionDate: 'asc' }, { knownFrom: 'desc' }],
    distinct: ['positionDate'],
    select: { positionDate: true, netAssets: true },
  });
  return rows.map((r) => ({
    date: iso(r.positionDate),
    netAssets: Number(r.netAssets.toString()),
  }));
}

/**
 * As cotas de fundo do cadastro (o que vale hoje) por CNPJ do fundo investido: um CNPJ pode ter
 * várias (uma por subclasse). Serve para reconhecer a linha de cota que o XML manda com ISIN de
 * preenchimento (`BR0000000000`) mas com o CNPJ do fundo investido.
 */
export async function quotasByCnpj(cnpjs: string[]): Promise<Map<string, string[]>> {
  const wanted = [
    ...new Set(cnpjs.map((c) => c.replace(/\D/g, '')).filter((c) => c.length === 14)),
  ];
  const map = new Map<string, string[]>();
  if (wanted.length === 0) return map;
  const rows = await prisma.instrumentVersion.findMany({
    where: {
      knownTo: null,
      validTo: null,
      category: { in: ['cota_fidc', 'cota_fii', 'cota_fundo'] },
      issuerCnpj: { in: wanted },
      // Só o instrumento que alguma fonte alcança: o resto da carga antiga, sem identificador, fica de fora.
      instrument: { identifiers: { some: { knownTo: null } } },
    },
    select: { instrumentId: true, issuerCnpj: true },
  });
  for (const row of rows) {
    if (!row.issuerCnpj) continue;
    const list = map.get(row.issuerCnpj) ?? [];
    if (!list.includes(row.instrumentId)) list.push(row.instrumentId);
    map.set(row.issuerCnpj, list);
  }
  return map;
}

/**
 * As carteiras da subclasse de cada dia do período (a versão mais recente conhecida de cada dia), da
 * mais antiga para a mais nova, mais a última anterior ao período (a base do primeiro dia).
 */
export async function classPositionsOfPeriod(
  classId: string,
  from: string,
  to: string,
  knownAt: Date,
): Promise<{ id: string; date: string; source: string }[]> {
  const [inside, before] = await Promise.all([
    prisma.adminPosition.findMany({
      where: {
        classId,
        positionDate: { gte: day(from), lte: day(to) },
        ...knownAtFilter(knownAt),
      },
      orderBy: [{ positionDate: 'asc' }, { knownFrom: 'desc' }],
      distinct: ['positionDate'],
      select: { id: true, positionDate: true, source: true },
    }),
    prisma.adminPosition.findFirst({
      where: { classId, positionDate: { lt: day(from) }, ...knownAtFilter(knownAt) },
      orderBy: [{ positionDate: 'desc' }, { knownFrom: 'desc' }],
      select: { id: true, positionDate: true, source: true },
    }),
  ]);
  const rows = before ? [before, ...inside] : inside;
  return rows.map((row) => ({ id: row.id, date: iso(row.positionDate), source: row.source }));
}

/** A categoria de cada instrumento, como o cadastro a vê hoje (para a classe de ativo). */
export async function instrumentCategories(ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const versions = await prisma.instrumentVersion.findMany({
    where: { instrumentId: { in: ids }, knownTo: null, validTo: null },
    orderBy: { validFrom: 'desc' },
    select: { instrumentId: true, category: true },
  });
  const map = new Map<string, string>();
  for (const v of versions) if (!map.has(v.instrumentId)) map.set(v.instrumentId, v.category);
  return map;
}

/* ----------------------------- preço médio informado pelo analista ----------------------------- */

/** O ativo existe no cadastro? */
export async function instrumentExists(instrumentId: string): Promise<boolean> {
  return (await prisma.instrument.count({ where: { id: instrumentId } })) > 0;
}

export interface CostAnchorRecord {
  id: string;
  fundId: string;
  classId: string;
  instrumentId: string;
  assetLabel: string;
  anchorDate: string;
  quantity: number;
  averagePrice: number;
  reason: string;
  recordedAt: Date;
  recordedBy: string | null;
  annulledAt: Date | null;
  annulledBy: string | null;
  annulReason: string | null;
}

type AnchorRow = {
  id: string;
  fundId: string;
  classId: string;
  instrumentId: string;
  assetLabel: string;
  anchorDate: Date;
  quantity: { toString(): string };
  averagePrice: { toString(): string };
  reason: string;
  recordedAt: Date;
  recordedBy: string | null;
  annulledAt: Date | null;
  annulledBy: string | null;
  annulReason: string | null;
};

const toAnchorRecord = (row: AnchorRow): CostAnchorRecord => ({
  id: row.id,
  fundId: row.fundId,
  classId: row.classId,
  instrumentId: row.instrumentId,
  assetLabel: row.assetLabel,
  anchorDate: iso(row.anchorDate),
  quantity: Number(row.quantity.toString()),
  averagePrice: Number(row.averagePrice.toString()),
  reason: row.reason,
  recordedAt: row.recordedAt,
  recordedBy: row.recordedBy,
  annulledAt: row.annulledAt,
  annulledBy: row.annulledBy,
  annulReason: row.annulReason,
});

/** Os preços médios informados para a subclasse, os anulados também, do mais novo para o mais antigo. */
export async function listCostAnchors(classId: string): Promise<CostAnchorRecord[]> {
  const rows = await prisma.positionCostAnchor.findMany({
    where: { classId },
    orderBy: [{ recordedAt: 'desc' }],
  });
  return rows.map(toAnchorRecord);
}

export async function findCostAnchor(id: string): Promise<CostAnchorRecord | null> {
  const row = await prisma.positionCostAnchor.findUnique({ where: { id } });
  return row ? toAnchorRecord(row) : null;
}

export async function createCostAnchor(input: {
  fundId: string;
  classId: string;
  instrumentId: string;
  assetLabel: string;
  anchorDate: string;
  quantity: number;
  averagePrice: number;
  reason: string;
  by: string | null;
}): Promise<CostAnchorRecord> {
  const row = await prisma.positionCostAnchor.create({
    data: {
      fundId: input.fundId,
      classId: input.classId,
      instrumentId: input.instrumentId,
      assetLabel: input.assetLabel,
      anchorDate: day(input.anchorDate),
      quantity: input.quantity,
      averagePrice: input.averagePrice,
      reason: input.reason,
      recordedBy: input.by,
    },
  });
  return toAnchorRecord(row);
}

/** Anula o lançamento (nada se apaga): fica no histórico com o motivo e quem anulou. */
export async function annulCostAnchor(input: {
  id: string;
  reason: string;
  by: string | null;
  now: Date;
}): Promise<CostAnchorRecord> {
  const row = await prisma.positionCostAnchor.update({
    where: { id: input.id },
    data: { annulledAt: input.now, annulledBy: input.by, annulReason: input.reason },
  });
  return toAnchorRecord(row);
}

/** Os nomes de quem lançou ou anulou, por id de usuário. */
export async function userNames(ids: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.length === 0) return new Map();
  const rows = await prisma.user.findMany({
    where: { id: { in: unique } },
    select: { id: true, name: true },
  });
  return new Map(rows.map((r) => [r.id, r.name]));
}
