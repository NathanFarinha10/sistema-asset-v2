import { prisma } from '@shared/database/prisma';

/** Quantos arquivos a lista traz, dos mais recentes para trás. */
export const FILE_LIST_LIMIT = 500;

const positionSummarySelect = {
  id: true,
  fundIndex: true,
  fundCnpj: true,
  fileFundName: true,
  headerIsin: true,
  positionDate: true,
  status: true,
  reconciled: true,
  checks: true,
  findings: true,
  knownTo: true,
} as const;

/**
 * Escopo por gestora: o filtro das carteiras de um arquivo. `allowed` são os fundos que a pessoa
 * alcança (nulo = todas, nada a filtrar). A carteira sem fundo casado só aparece para "todas".
 */
const positionsOf = (allowed: ReadonlySet<string> | null) =>
  allowed === null ? undefined : { fundId: { in: [...allowed] } };

/**
 * Os arquivos recebidos, cada um com a última execução e as carteiras dela. Com escopo, só os
 * arquivos que têm carteira de um fundo do escopo, e só essas carteiras.
 */
export async function listFiles(allowed: ReadonlySet<string> | null = null) {
  const positions = positionsOf(allowed);
  return prisma.ingestionFile.findMany({
    where: positions ? { runs: { some: { positions: { some: positions } } } } : undefined,
    orderBy: { receivedAt: 'desc' },
    take: FILE_LIST_LIMIT,
    include: {
      runs: {
        orderBy: { startedAt: 'desc' },
        take: 1,
        include: {
          positions: {
            where: positions,
            select: positionSummarySelect,
            orderBy: { fundIndex: 'asc' },
          },
        },
      },
    },
  });
}
export type FileListRow = Awaited<ReturnType<typeof listFiles>>[number];

/** O mesmo resumo da lista, para um arquivo só (todas as carteiras da última execução). */
export async function findFileForSummary(id: string, allowed: ReadonlySet<string> | null = null) {
  return prisma.ingestionFile.findUnique({
    where: { id },
    include: {
      runs: {
        orderBy: { startedAt: 'desc' },
        take: 1,
        include: { positions: { where: positionsOf(allowed), select: positionSummarySelect } },
      },
    },
  });
}

/** No painel, as carteiras mais recentes de cada execução (a reconstrução tem milhares). */
export const FILE_POSITIONS_LIMIT = 50;

/**
 * O arquivo, todas as execuções e, de cada uma, as carteiras mais recentes (com o número de
 * linhas) e o total. Com escopo, só as carteiras dos fundos do escopo entram (e são contadas).
 */
export async function findFileDetail(id: string, allowed: ReadonlySet<string> | null = null) {
  const positions = positionsOf(allowed);
  return prisma.ingestionFile.findUnique({
    where: { id },
    include: {
      runs: {
        orderBy: { startedAt: 'desc' },
        include: {
          positions: {
            where: positions,
            orderBy: [{ positionDate: 'desc' }, { fundIndex: 'asc' }],
            take: FILE_POSITIONS_LIMIT,
            include: { _count: { select: { lines: true, provisions: true } } },
          },
          _count: { select: { positions: { where: positions } } },
        },
      },
    },
  });
}
export type FileDetailRow = NonNullable<Awaited<ReturnType<typeof findFileDetail>>>;

/** Uma carteira com as linhas e as provisões, e o arquivo de onde veio. */
export async function findPositionDetail(id: string) {
  return prisma.adminPosition.findUnique({
    where: { id },
    include: {
      lines: { orderBy: { lineOrder: 'asc' } },
      provisions: { orderBy: { provisionOrder: 'asc' } },
      run: { include: { file: true } },
    },
  });
}
export type PositionDetailRow = NonNullable<Awaited<ReturnType<typeof findPositionDetail>>>;

/**
 * Os fundos de todas as carteiras que o arquivo gerou (nulo no item = carteira sem fundo casado).
 * `null` quando o arquivo não existe. É o que decide se quem reprocessa pode mexer no arquivo.
 */
export async function fundsOfFile(id: string): Promise<(string | null)[] | null> {
  const file = await prisma.ingestionFile.findUnique({ where: { id }, select: { id: true } });
  if (!file) return null;
  const rows = await prisma.adminPosition.findMany({
    where: { run: { fileId: id } },
    select: { fundId: true },
    distinct: ['fundId'],
  });
  return rows.map((row) => row.fundId);
}
