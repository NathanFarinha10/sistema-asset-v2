import { prisma } from '@shared/database/prisma';

import type { Correspondence } from '../utils/correspondences';

/**
 * Leitura para Cadastro › Fontes e correspondências. Lê os identificadores de instrumentos,
 * fundos e subclasses, os arquivos da ingestão, as coletas de mercado e a fila, cada um na sua
 * tabela, sem importar os módulos donos (modelo de leitura).
 */

const open = { knownTo: null, validTo: null };
const latestName = {
  where: { knownTo: null },
  orderBy: { validFrom: 'desc' as const },
  take: 1,
  select: { name: true },
};

/** Todas as correspondências vigentes, com o nome da entidade. */
export async function correspondences(): Promise<Correspondence[]> {
  const [instruments, funds, classes] = await Promise.all([
    prisma.instrumentIdentifier.findMany({
      where: open,
      include: { instrument: { select: { versions: latestName } } },
    }),
    prisma.fundIdentifier.findMany({
      where: open,
      include: { fund: { select: { versions: latestName } } },
    }),
    prisma.fundClassIdentifier.findMany({
      where: open,
      include: {
        fundClass: {
          select: { versions: latestName, fund: { select: { versions: latestName } } },
        },
      },
    }),
  ]);
  const base = (row: {
    id: string;
    kind: string;
    value: string;
    source: string;
    firstSeenOn: Date | null;
    lastSeenOn: Date | null;
    validFrom: Date;
  }) => ({
    id: row.id,
    kind: row.kind,
    value: row.value,
    source: row.source,
    firstSeenOn: row.firstSeenOn,
    lastSeenOn: row.lastSeenOn,
    validFrom: row.validFrom,
  });
  return [
    ...instruments.map((row) => ({
      ...base(row),
      entityType: 'instrumento' as const,
      entityId: row.instrumentId,
      entityName: row.instrument.versions[0]?.name ?? '—',
    })),
    ...funds.map((row) => ({
      ...base(row),
      entityType: 'fundo' as const,
      entityId: row.fundId,
      entityName: row.fund.versions[0]?.name ?? '—',
    })),
    ...classes.map((row) => ({
      ...base(row),
      entityType: 'classe' as const,
      entityId: row.classId,
      entityName: `${row.fundClass.fund.versions[0]?.name ?? '—'} › ${row.fundClass.versions[0]?.name ?? '—'}`,
    })),
  ];
}

/** A chegada de arquivos por fonte: quantos e o último. */
export async function fileArrivals() {
  const rows = await prisma.ingestionFile.groupBy({
    by: ['source'],
    _count: { _all: true },
    _max: { receivedAt: true },
  });
  return new Map(rows.map((r) => [r.source, { files: r._count._all, last: r._max.receivedAt }]));
}

/**
 * As carteiras vigentes por fonte: quantas e a data da mais recente. A fonte é a da carteira,
 * não a do arquivo: a reconstrução chegou em arquivos do sistema anterior, mas cada carteira
 * guarda se veio do XML ou da memória de cálculo.
 */
export async function positionsBySource() {
  const rows = await prisma.adminPosition.groupBy({
    by: ['source'],
    where: { knownTo: null },
    _count: { _all: true },
    _max: { positionDate: true },
  });
  return new Map(
    rows.map((r) => [r.source, { positions: r._count._all, lastDate: r._max.positionDate }]),
  );
}

/** A última coleta de mercado concluída. */
export async function lastMarketCollection() {
  const row = await prisma.marketCollection.findFirst({
    where: { finishedAt: { not: null } },
    orderBy: { finishedAt: 'desc' },
    select: { finishedAt: true, trigger: true },
  });
  return row ? { at: row.finishedAt, trigger: row.trigger } : null;
}

/** Pendências abertas na fila, pela fonte da carteira (ou do arquivo, quando é dele). */
export async function openPendenciesBySource() {
  const items = await prisma.queueItem.findMany({
    where: { origin: 'ingestao', status: { in: ['OPEN', 'IN_PROGRESS', 'WAITING'] } },
    select: { subjectType: true, subjectId: true },
  });
  const positionIds = items
    .filter((i) => i.subjectType === 'carteira' && i.subjectId)
    .map((i) => i.subjectId as string);
  const fileIds = items
    .filter((i) => i.subjectType === 'arquivo' && i.subjectId)
    .map((i) => i.subjectId as string);
  const [positions, files] = await Promise.all([
    prisma.adminPosition.findMany({
      where: { id: { in: positionIds } },
      select: { id: true, source: true },
    }),
    prisma.ingestionFile.findMany({
      where: { id: { in: fileIds } },
      select: { id: true, source: true },
    }),
  ]);
  const sourceOf = new Map<string, string>([
    ...positions.map((p) => [p.id, p.source] as [string, string]),
    ...files.map((f) => [f.id, f.source] as [string, string]),
  ]);
  const counts = new Map<string, number>();
  for (const item of items) {
    const source = item.subjectId ? sourceOf.get(item.subjectId) : undefined;
    if (source) counts.set(source, (counts.get(source) ?? 0) + 1);
  }
  return counts;
}

/** As linhas de carteira sem par ou em conflito que estão abertas na fila, com a linha. */
export async function unmatchedItems() {
  const items = await prisma.queueItem.findMany({
    where: {
      origin: 'ingestao',
      kind: { in: ['linha_sem_par', 'linha_em_conflito'] },
      status: { in: ['OPEN', 'IN_PROGRESS', 'WAITING'] },
    },
    select: {
      id: true,
      kind: true,
      subjectId: true,
      subjectLabel: true,
      details: true,
      createdAt: true,
    },
    orderBy: { createdAt: 'asc' },
  });
  const positions = await prisma.adminPosition.findMany({
    where: { id: { in: items.map((i) => i.subjectId).filter((v): v is string => Boolean(v)) } },
    select: {
      id: true,
      positionDate: true,
      source: true,
      run: {
        select: { file: { select: { id: true, originalName: true, source: true } } },
      },
    },
  });
  return { items, positions: new Map(positions.map((p) => [p.id, p])) };
}

/** A linha de uma carteira, pela ordem no arquivo. */
export async function positionLine(positionId: string, lineOrder: number) {
  return prisma.adminPositionLine.findFirst({
    where: { positionId, lineOrder },
    select: {
      lineOrder: true,
      block: true,
      code: true,
      isin: true,
      description: true,
      issuerCnpj: true,
      marketValue: true,
      instrumentId: true,
    },
  });
}

/** Os nomes dos instrumentos em disputa numa linha em conflito. */
export async function instrumentNames(ids: string[]) {
  if (ids.length === 0) return new Map<string, string>();
  const rows = await prisma.instrumentVersion.findMany({
    where: { instrumentId: { in: ids }, knownTo: null },
    orderBy: { validFrom: 'asc' },
    select: { instrumentId: true, name: true },
  });
  return new Map(rows.map((r) => [r.instrumentId, r.name]));
}
