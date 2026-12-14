import { prisma } from '@shared/database/prisma';

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

export function listDailyClasses() {
  return prisma.fundClassVersion.findMany({
    where: { validTo: null, knownTo: null },
    select: {
      classId: true,
      name: true,
      fundClass: {
        select: {
          fundId: true,
          fund: {
            select: {
              versions: {
                where: { knownTo: null, validTo: null },
                select: { name: true },
                take: 1,
              },
            },
          },
          adminPositions: {
            where: { knownTo: null, status: 'publicada' },
            orderBy: { positionDate: 'desc' },
            select: { positionDate: true },
            take: 1,
          },
        },
      },
    },
  });
}

export function recentReviews() {
  return prisma.dailyPortfolioReview.findMany({
    where: { voidedAt: null },
    orderBy: [{ receivedAt: 'desc' }, { id: 'desc' }],
    distinct: ['classId', 'positionDate'],
    select: { classId: true, positionDate: true, publishedAt: true },
  });
}

export function latestHistoryDates() {
  return prisma.adminPosition.groupBy({
    by: ['classId'],
    where: { classId: { not: null }, status: 'publicada', dailyPortfolioPublication: null },
    _max: { positionDate: true },
  });
}

export function findDailyReview(classId: string, date: string) {
  return prisma.dailyPortfolioReview.findFirst({
    where: { classId, positionDate: day(date), voidedAt: null },
    orderBy: [{ receivedAt: 'desc' }, { id: 'desc' }],
  });
}

/** Devolve o pedido de aprovação pendente da carteira à revisão (só se ainda estiver pendente). */
export async function withdrawPendingRequest(id: string, by: string, note: string, now: Date) {
  const request = await prisma.approvalRequest.findFirst({
    where: { kind: 'publicacao_de_carteira', subjectId: id, status: 'pendente' },
    select: { id: true, requestedBy: true },
  });
  if (!request) return { status: 'sem_pedido' as const };
  if (request.requestedBy !== by) return { status: 'de_outra_pessoa' as const };
  const closed = await prisma.approvalRequest.updateMany({
    where: { id: request.id, status: 'pendente' },
    data: { status: 'cancelado', decidedBy: by, decidedAt: now, decisionNote: note, openKey: null },
  });
  return { status: closed.count === 1 ? ('cancelado' as const) : ('sem_pedido' as const) };
}

/** Anula a revisão ainda não publicada: o upload fica guardado, mas deixa de valer. */
export async function voidUnpublishedReview(id: string, by: string, reason: string, now: Date) {
  const result = await prisma.dailyPortfolioReview.updateMany({
    where: { id, voidedAt: null, publishedAt: null },
    data: { voidedAt: now, voidedBy: by, voidReason: reason },
  });
  return result.count === 1;
}

/**
 * Anula a carteira publicada (aprovada): fecha o conhecimento da versão no histórico oficial e
 * marca a revisão, numa transação. Nada se apaga (ADR 0004).
 */
export function voidPublishedReview(id: string, by: string, reason: string, now: Date) {
  return prisma.$transaction(async (tx) => {
    const review = await tx.dailyPortfolioReview.findUniqueOrThrow({ where: { id } });
    if (review.voidedAt) return review.publishedPositionId;
    if (review.publishedPositionId) {
      await tx.adminPosition.updateMany({
        where: { id: review.publishedPositionId, knownTo: null },
        data: { knownTo: now },
      });
    }
    await tx.dailyPortfolioReview.update({
      where: { id },
      data: { voidedAt: now, voidedBy: by, voidReason: reason },
    });
    return review.publishedPositionId;
  });
}

/** Há carteira oficial (versão vigente) da classe nesse dia? */
export async function hasPublishedPosition(classId: string, date: string): Promise<boolean> {
  const count = await prisma.adminPosition.count({
    where: { classId, positionDate: day(date), status: 'publicada', knownTo: null },
  });
  return count > 0;
}

/** Os ativos do cadastro como a carteira manual os precisa: nome, categoria, emissor e códigos. */
export async function instrumentsByIds(ids: string[]) {
  if (ids.length === 0) return [];
  const [versions, identifiers] = await Promise.all([
    prisma.instrumentVersion.findMany({
      where: { instrumentId: { in: ids }, knownTo: null, validTo: null },
      select: { instrumentId: true, name: true, category: true, issuerCnpj: true },
    }),
    prisma.instrumentIdentifier.findMany({
      where: {
        instrumentId: { in: ids },
        knownTo: null,
        kind: { in: ['isin', 'ticker', 'cetip'] },
      },
      select: { instrumentId: true, kind: true, value: true },
    }),
  ]);
  return versions.map((version) => ({
    id: version.instrumentId,
    name: version.name,
    category: version.category,
    issuerCnpj: version.issuerCnpj,
    isin:
      identifiers.find((i) => i.instrumentId === version.instrumentId && i.kind === 'isin')
        ?.value ?? null,
    code:
      identifiers.find(
        (i) =>
          i.instrumentId === version.instrumentId && (i.kind === 'ticker' || i.kind === 'cetip'),
      )?.value ?? null,
  }));
}

export function findReview(id: string) {
  return prisma.dailyPortfolioReview.findUnique({ where: { id } });
}

export function findPreviousPortfolio(classId: string, date: string, now: Date) {
  return prisma.adminPosition.findFirst({
    where: {
      classId,
      positionDate: { lt: day(date) },
      status: 'publicada',
      knownFrom: { lte: now },
      OR: [{ knownTo: null }, { knownTo: { gt: now } }],
    },
    orderBy: [{ positionDate: 'desc' }, { source: 'desc' }, { knownFrom: 'desc' }],
    include: { lines: { orderBy: { lineOrder: 'asc' } } },
  });
}

export async function reviewMetadata(id: string, runId: string) {
  const [request, run] = await Promise.all([
    prisma.approvalRequest.findFirst({
      where: { kind: 'publicacao_de_carteira', subjectId: id },
      orderBy: { requestedAt: 'desc' },
      select: { id: true, status: true, decisionNote: true, payload: true },
    }),
    prisma.ingestionRun.findUniqueOrThrow({
      where: { id: runId },
      select: { file: { select: { id: true, originalName: true } } },
    }),
  ]);
  return { request, file: run.file };
}
