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

/** Os arquivos recebidos, cada um com a última execução e as carteiras dela. */
export async function listFiles() {
  return prisma.ingestionFile.findMany({
    orderBy: { receivedAt: 'desc' },
    take: FILE_LIST_LIMIT,
    include: {
      runs: {
        orderBy: { startedAt: 'desc' },
        take: 1,
        include: { positions: { select: positionSummarySelect, orderBy: { fundIndex: 'asc' } } },
      },
    },
  });
}
export type FileListRow = Awaited<ReturnType<typeof listFiles>>[number];

/** O mesmo resumo da lista, para um arquivo só (todas as carteiras da última execução). */
export async function findFileForSummary(id: string) {
  return prisma.ingestionFile.findUnique({
    where: { id },
    include: {
      runs: {
        orderBy: { startedAt: 'desc' },
        take: 1,
        include: { positions: { select: positionSummarySelect } },
      },
    },
  });
}

/** No painel, as carteiras mais recentes de cada execução (a reconstrução tem milhares). */
export const FILE_POSITIONS_LIMIT = 50;

/**
 * O arquivo, todas as execuções e, de cada uma, as carteiras mais recentes (com o número de
 * linhas) e o total.
 */
export async function findFileDetail(id: string) {
  return prisma.ingestionFile.findUnique({
    where: { id },
    include: {
      runs: {
        orderBy: { startedAt: 'desc' },
        include: {
          positions: {
            orderBy: [{ positionDate: 'desc' }, { fundIndex: 'asc' }],
            take: FILE_POSITIONS_LIMIT,
            include: { _count: { select: { lines: true, provisions: true } } },
          },
          _count: { select: { positions: true } },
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
