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

/** O arquivo, todas as execuções e as carteiras da última, com o número de linhas. */
export async function findFileDetail(id: string) {
  return prisma.ingestionFile.findUnique({
    where: { id },
    include: {
      runs: {
        orderBy: { startedAt: 'desc' },
        include: {
          positions: {
            orderBy: { fundIndex: 'asc' },
            include: { _count: { select: { lines: true, provisions: true } } },
          },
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
