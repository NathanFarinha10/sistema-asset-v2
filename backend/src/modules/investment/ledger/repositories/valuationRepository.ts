import type { Prisma } from '@prisma/client';

import { prisma } from '@shared/database/prisma';

import { MANUAL_PRICE_SOURCE, type OfficialQuota, type PriceObservation } from '../utils/pricing';

/**
 * Entradas e saídas da cota gerencial. Preços e cota oficial são lidos das carteiras de
 * fonte (tabelas da ingestão, só leitura; o livro não importa o módulo de ingestão), sempre
 * "como sabíamos em" `knownAt` (ADR 0004).
 */

const day = (iso: string): Date => new Date(`${iso}T00:00:00.000Z`);
const iso = (date: Date): string => date.toISOString().slice(0, 10);
const toJson = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value ?? null)) as Prisma.InputJsonValue;

const knownAtFilter = (knownAt: Date) => ({
  knownFrom: { lte: knownAt },
  OR: [{ knownTo: null }, { knownTo: { gt: knownAt } }],
});

/**
 * O PU de cada ativo em cada carteira de fonte da classe até o dia. Sem PU no arquivo, vale
 * o valor ÷ quantidade da linha. Linha sem instrumento casado não dá preço.
 */
export async function priceObservations(
  classId: string,
  upTo: string,
  knownAt: Date,
): Promise<PriceObservation[]> {
  const rows = await prisma.adminPositionLine.findMany({
    where: {
      instrumentId: { not: null },
      position: { classId, positionDate: { lte: day(upTo) }, ...knownAtFilter(knownAt) },
    },
    select: {
      instrumentId: true,
      unitPrice: true,
      quantity: true,
      marketValue: true,
      position: { select: { id: true, positionDate: true, source: true } },
    },
  });
  const observations: PriceObservation[] = [];
  for (const row of rows) {
    const quantity = row.quantity === null ? null : Number(row.quantity);
    const price =
      row.unitPrice !== null
        ? Number(row.unitPrice)
        : quantity
          ? Math.abs(Number(row.marketValue) / quantity)
          : null;
    if (price === null || !row.instrumentId) continue;
    observations.push({
      instrumentId: row.instrumentId,
      date: iso(row.position.positionDate),
      source: row.position.source,
      price,
      ref: row.position.id,
    });
  }
  // O preço manual aprovado (Backoffice › Preços) vale para o ativo em todo fundo, a partir da
  // aprovação e até a anulação (lido da tabela, sem importar o módulo de preços). Inclui o
  // ativo que nenhuma carteira de fonte precificou: é para ele, muitas vezes, que se informa.
  const manual = await prisma.manualPrice.findMany({
    where: {
      priceDate: { lte: day(upTo) },
      createdAt: { lte: knownAt },
      OR: [{ annulledAt: null }, { annulledAt: { gt: knownAt } }],
    },
    select: { id: true, instrumentId: true, priceDate: true, price: true },
  });
  for (const m of manual) {
    observations.push({
      instrumentId: m.instrumentId,
      date: iso(m.priceDate),
      source: MANUAL_PRICE_SOURCE,
      price: Number(m.price),
      ref: m.id,
    });
  }
  return observations;
}

/** A cota do administrador no dia, de uma das fontes oficiais. */
export async function officialQuota(
  classId: string,
  date: string,
  knownAt: Date,
  sources: string[],
): Promise<OfficialQuota | null> {
  const row = await prisma.adminPosition.findFirst({
    where: {
      classId,
      positionDate: day(date),
      source: { in: sources },
      ...knownAtFilter(knownAt),
    },
    orderBy: { knownFrom: 'desc' },
    select: { id: true, source: true, quotaValue: true, netAssets: true },
  });
  if (!row) return null;
  return {
    source: row.source,
    date,
    quotaValue: Number(row.quotaValue),
    netAssets: Number(row.netAssets),
    ref: row.id,
  };
}

/** Os instrumentos cujo emissor, no cadastro de hoje, é um fundo da casa. */
export async function houseFundInstruments(ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const versions = await prisma.instrumentVersion.findMany({
    where: { instrumentId: { in: ids }, knownTo: null, validTo: null },
    select: { instrumentId: true, issuerCnpj: true },
  });
  const cnpjs = [...new Set(versions.flatMap((v) => (v.issuerCnpj ? [v.issuerCnpj] : [])))];
  if (cnpjs.length === 0) return new Set();
  const house = await prisma.issuerVersion.findMany({
    where: {
      knownTo: null,
      validTo: null,
      houseFundId: { not: null },
      issuer: { cnpj: { in: cnpjs } },
    },
    select: { issuer: { select: { cnpj: true } } },
  });
  const houseCnpjs = new Set(house.map((h) => h.issuer.cnpj));
  return new Set(
    versions.filter((v) => v.issuerCnpj && houseCnpjs.has(v.issuerCnpj)).map((v) => v.instrumentId),
  );
}

/**
 * Os ativos negociados em bolsa (ações, FIIs): o PU do XML do dia deles é o fechamento da B3,
 * a mesma cotação que a paralela buscaria.
 */
export async function listedInstruments(ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const [versions, tickers] = await Promise.all([
    prisma.instrumentVersion.findMany({
      where: {
        instrumentId: { in: ids },
        knownTo: null,
        validTo: null,
        OR: [{ mold: 'participacao_listada' }, { category: { in: ['cota_fii', 'acao'] } }],
      },
      select: { instrumentId: true },
    }),
    // FII cadastrado como cota de fundo também tem ticker: quem tem ticker negocia em bolsa.
    prisma.instrumentIdentifier.findMany({
      where: { instrumentId: { in: ids }, kind: 'ticker', knownTo: null },
      select: { instrumentId: true },
    }),
  ]);
  return new Set([...versions, ...tickers].map((row) => row.instrumentId));
}

export type ValuationToWrite = Omit<
  Prisma.LedgerValuationUncheckedCreateInput,
  'id' | 'runAt' | 'pricingPolicy' | 'lines'
> & { pricingPolicy: unknown; lines: unknown };

export async function saveValuation(data: ValuationToWrite) {
  return prisma.ledgerValuation.create({
    data: { ...data, pricingPolicy: toJson(data.pricingPolicy), lines: toJson(data.lines) },
  });
}

/** A execução mais recente do dia (a que vale). */
export async function latestValuation(classId: string, date: string) {
  return prisma.ledgerValuation.findFirst({
    where: { classId, valuationDate: day(date) },
    orderBy: { runAt: 'desc' },
  });
}
export type ValuationRow = NonNullable<Awaited<ReturnType<typeof latestValuation>>>;

/** A execução que vale em cada dia já calculado, do mais recente para o mais antigo. */
export async function valuationSeries(classId: string, limit: number) {
  const rows = await prisma.ledgerValuation.findMany({
    where: { classId },
    orderBy: [{ valuationDate: 'desc' }, { runAt: 'desc' }],
    distinct: ['valuationDate'],
    take: limit,
  });
  return rows;
}

/**
 * O que mudou depois da execução e afeta o dia: lançamentos registrados depois dela com
 * operação até o dia, e carteiras de fonte (preços) conhecidas depois dela até o dia.
 */
export async function changesSince(classId: string, date: string, since: Date) {
  const [entries, positions] = await Promise.all([
    prisma.ledgerEntry.count({
      where: { classId, recordedAt: { gt: since }, tradeDate: { lte: day(date) } },
    }),
    prisma.adminPosition.count({
      where: { classId, knownFrom: { gt: since }, positionDate: { lte: day(date) } },
    }),
  ]);
  return { entries, positions };
}
