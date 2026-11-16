import { prisma } from '@shared/database/prisma';
import { MANUAL_PRICE_SOURCE, type PriceObservation } from '@shared/domain/pricing';

/**
 * Backoffice › Preços lê as carteiras de fonte (tabelas da ingestão) e o cadastro pelas
 * tabelas, sem importar esses módulos. Escreve só o preço manual, que não se apaga: anula-se.
 */

const iso = (date: Date): string => date.toISOString().slice(0, 10);
const day = (value: string): Date => new Date(`${value}T00:00:00.000Z`);

export { classes } from '@shared/database/classQuotaSeries';

/** A carteira vigente mais recente de cada classe até o dia, com as linhas. */
export async function latestPortfolios(upTo: string) {
  return prisma.adminPosition.findMany({
    where: { classId: { not: null }, knownTo: null, positionDate: { lte: day(upTo) } },
    orderBy: [{ classId: 'asc' }, { positionDate: 'desc' }, { knownFrom: 'desc' }],
    distinct: ['classId'],
    select: {
      id: true,
      classId: true,
      positionDate: true,
      lines: {
        where: { exposure: 'propria' },
        select: { instrumentId: true, marketValue: true },
      },
    },
  });
}

const priceOf = (line: {
  unitPrice: { toString(): string } | null;
  quantity: { toString(): string } | null;
  marketValue: { toString(): string };
}): number | null => {
  if (line.unitPrice !== null) return Number(line.unitPrice.toString());
  const quantity = line.quantity === null ? null : Number(line.quantity.toString());
  return quantity ? Math.abs(Number(line.marketValue.toString()) / quantity) : null;
};

/**
 * As observações de preço dos ativos entre as datas: o PU de cada carteira de fonte vigente
 * (sem PU, valor ÷ quantidade) e o preço manual vigente.
 */
export async function observations(
  instrumentIds: string[],
  from: string,
  to: string,
): Promise<(PriceObservation & { classId: string | null })[]> {
  if (instrumentIds.length === 0) return [];
  const [rows, manual] = await Promise.all([
    prisma.adminPositionLine.findMany({
      where: {
        instrumentId: { in: instrumentIds },
        position: { knownTo: null, positionDate: { gte: day(from), lte: day(to) } },
      },
      select: {
        instrumentId: true,
        unitPrice: true,
        quantity: true,
        marketValue: true,
        position: { select: { id: true, classId: true, positionDate: true, source: true } },
      },
    }),
    prisma.manualPrice.findMany({
      where: {
        instrumentId: { in: instrumentIds },
        annulledAt: null,
        priceDate: { gte: day(from), lte: day(to) },
      },
      select: { id: true, instrumentId: true, priceDate: true, price: true },
    }),
  ]);
  const out: (PriceObservation & { classId: string | null })[] = [];
  for (const row of rows) {
    const price = priceOf(row);
    if (price === null || !row.instrumentId) continue;
    out.push({
      instrumentId: row.instrumentId,
      date: iso(row.position.positionDate),
      source: row.position.source,
      price,
      ref: row.position.id,
      classId: row.position.classId,
    });
  }
  for (const m of manual) {
    out.push({
      instrumentId: m.instrumentId,
      date: iso(m.priceDate),
      source: MANUAL_PRICE_SOURCE,
      price: Number(m.price),
      ref: m.id,
      classId: null,
    });
  }
  return out;
}

export async function instrumentInfos(ids: string[]) {
  const map = new Map<string, { name: string; category: string; desk: string }>();
  if (ids.length === 0) return map;
  const rows = await prisma.instrumentVersion.findMany({
    where: { instrumentId: { in: ids }, knownTo: null },
    orderBy: { validFrom: 'asc' },
    select: { instrumentId: true, name: true, category: true, desk: true },
  });
  for (const r of rows) {
    map.set(r.instrumentId, { name: r.name, category: r.category, desk: r.desk });
  }
  return map;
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

export async function instrumentExists(id: string) {
  return (await prisma.instrument.count({ where: { id } })) > 0;
}

/* ------------------------------------ preço manual ------------------------------------ */

export async function listManual(filter: { instrumentId?: string; limit?: number } = {}) {
  return prisma.manualPrice.findMany({
    where: filter.instrumentId ? { instrumentId: filter.instrumentId } : {},
    orderBy: [{ priceDate: 'desc' }, { createdAt: 'desc' }],
    take: filter.limit ?? 200,
  });
}
export type ManualRow = Awaited<ReturnType<typeof listManual>>[number];

export async function findManual(id: string) {
  return prisma.manualPrice.findUnique({ where: { id } });
}

export async function activeManual(instrumentId: string, date: string) {
  return prisma.manualPrice.findFirst({
    where: { instrumentId, priceDate: day(date), annulledAt: null },
  });
}

export async function createManual(data: {
  instrumentId: string;
  priceDate: string;
  price: number;
  reason: string;
  requestedBy: string;
  approvedBy: string;
}) {
  const created = await prisma.manualPrice.create({
    data: { ...data, priceDate: day(data.priceDate) },
    select: { id: true },
  });
  return created.id;
}

export async function annulManual(id: string, by: string, reason: string, now: Date) {
  await prisma.manualPrice.update({
    where: { id },
    data: { annulledAt: now, annulledBy: by, annulReason: reason },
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
