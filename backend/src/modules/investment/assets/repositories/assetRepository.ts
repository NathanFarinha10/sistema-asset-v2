import { prisma } from '@shared/database/prisma';

import type { Holding } from '../utils/holdings';

/**
 * O que a Operação mostra de cada ativo, lido das tabelas da ingestão (ABOR), do cadastro e dos
 * fundos, só leitura e sem importar esses módulos. Vale a última carteira de cada classe até o
 * dia, "como sabíamos em" `knownAt` (ADR 0004).
 */

const iso = (date: Date): string => date.toISOString().slice(0, 10);
const day = (value: string): Date => new Date(`${value}T00:00:00.000Z`);
const num = (value: { toString(): string } | null): number | null =>
  value === null ? null : Number(value.toString());

const knownAtFilter = (knownAt: Date) => ({
  knownFrom: { lte: knownAt },
  OR: [{ knownTo: null }, { knownTo: { gt: knownAt } }],
});

export interface LatestLines {
  holdings: (Holding & { description: string })[];
  /** Linhas sem instrumento casado: não entram em ativo nenhum até o cadastro casar. */
  unmatched: { lines: number; marketValue: number; positions: number };
}

/** As linhas da última carteira de cada classe até o dia (de um ativo, se `instrumentId`). */
export async function latestLines(
  upTo: string,
  knownAt: Date,
  instrumentId?: string,
): Promise<LatestLines> {
  const positions = await prisma.adminPosition.findMany({
    where: { classId: { not: null }, positionDate: { lte: day(upTo) }, ...knownAtFilter(knownAt) },
    orderBy: [{ classId: 'asc' }, { positionDate: 'desc' }, { knownFrom: 'desc' }],
    distinct: ['classId'],
    select: { id: true, fundId: true, classId: true, positionDate: true, source: true },
  });
  const byId = new Map(positions.map((p) => [p.id, p]));
  const lines = await prisma.adminPositionLine.findMany({
    where: {
      positionId: { in: positions.map((p) => p.id) },
      ...(instrumentId ? { instrumentId } : {}),
    },
    select: {
      positionId: true,
      instrumentId: true,
      quantity: true,
      unitPrice: true,
      marketValue: true,
      exposure: true,
      description: true,
    },
  });

  const holdings: LatestLines['holdings'] = [];
  const unmatched = { lines: 0, marketValue: 0, positions: new Set<string>() };
  for (const line of lines) {
    const position = byId.get(line.positionId);
    if (!position?.classId || !position.fundId) continue;
    if (!line.instrumentId) {
      unmatched.lines += 1;
      unmatched.marketValue += Number(line.marketValue.toString());
      unmatched.positions.add(line.positionId);
      continue;
    }
    holdings.push({
      instrumentId: line.instrumentId,
      fundId: position.fundId,
      classId: position.classId,
      positionId: position.id,
      date: iso(position.positionDate),
      source: position.source,
      quantity: num(line.quantity),
      unitPrice: num(line.unitPrice),
      marketValue: Number(line.marketValue.toString()),
      exposure: line.exposure,
      description: line.description,
    });
  }
  return {
    holdings,
    unmatched: {
      lines: unmatched.lines,
      marketValue: unmatched.marketValue,
      positions: unmatched.positions.size,
    },
  };
}

export interface InstrumentInfo {
  id: string;
  name: string;
  category: string;
  mold: string;
  desk: string;
  issuerCnpj: string | null;
}

/** O instrumento como o cadastro o vê hoje (nome, categoria, molde, mesa e emissor). */
export async function instruments(ids?: string[]): Promise<Map<string, InstrumentInfo>> {
  const versions = await prisma.instrumentVersion.findMany({
    where: { knownTo: null, validTo: null, ...(ids ? { instrumentId: { in: ids } } : {}) },
    orderBy: { validFrom: 'desc' },
    select: {
      instrumentId: true,
      name: true,
      category: true,
      mold: true,
      desk: true,
      issuerCnpj: true,
    },
  });
  const map = new Map<string, InstrumentInfo>();
  for (const v of versions) {
    if (map.has(v.instrumentId)) continue;
    map.set(v.instrumentId, {
      id: v.instrumentId,
      name: v.name,
      category: v.category,
      mold: v.mold,
      desk: v.desk,
      issuerCnpj: v.issuerCnpj,
    });
  }
  return map;
}

/**
 * A especialidade da mesa cadastrada (ADR 0012), lida da organização. Até a regra mesa × classe
 * de ativo existir (fase 2), o campo `mesa` do instrumento guarda a especialidade.
 */
export async function deskSpecialty(slug: string): Promise<string | null> {
  const version = await prisma.orgUnitVersion.findFirst({
    where: { unit: { slug, kind: 'mesa' }, knownTo: null, validTo: null },
    select: { specialty: true },
  });
  return version?.specialty ?? null;
}

/** Nomes dos fundos e das classes, como o cadastro os conhece hoje. */
export async function fundAndClassNames(fundIds: string[], classIds: string[]) {
  const [funds, classes] = await Promise.all([
    prisma.fundVersion.findMany({
      where: { fundId: { in: fundIds }, knownTo: null, validTo: null },
      select: { fundId: true, name: true },
    }),
    prisma.fundClassVersion.findMany({
      where: { classId: { in: classIds }, knownTo: null },
      orderBy: { validFrom: 'desc' },
      select: { classId: true, name: true },
    }),
  ]);
  const classNames = new Map<string, string>();
  for (const c of classes) if (!classNames.has(c.classId)) classNames.set(c.classId, c.name);
  return { funds: new Map(funds.map((f) => [f.fundId, f.name])), classes: classNames };
}
