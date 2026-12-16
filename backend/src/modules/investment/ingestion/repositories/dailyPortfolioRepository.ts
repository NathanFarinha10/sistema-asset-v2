import { annulFundMovements } from '@shared/database/fundMovements';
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

/** O fundo dono da subclasse, ou nulo quando a subclasse não existe (o 404 é de quem chama). */
export async function fundIdOfClass(classId: string): Promise<string | null> {
  const row = await prisma.fundClass.findUnique({
    where: { id: classId },
    select: { fundId: true },
  });
  return row?.fundId ?? null;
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
      // As movimentações que esta carteira confirmou deixam de valer junto com ela.
      await annulFundMovements(
        tx,
        { evidencePositionId: review.publishedPositionId },
        { by, reason: `Carteira anulada: ${reason}`, now },
      );
      await tx.positionEvent.updateMany({
        where: { evidencePositionId: review.publishedPositionId, annulledAt: null },
        data: { annulledAt: now, annulledBy: by, annulReason: `Carteira anulada: ${reason}` },
      });
    }
    await tx.dailyPortfolioReview.update({
      where: { id },
      data: { voidedAt: now, voidedBy: by, voidReason: reason },
    });
    return review.publishedPositionId;
  });
}

/** Há carteira oficial (versão vigente) da subclasse nesse dia? */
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

/**
 * As boletas registradas da subclasse que a carteira do dia deveria mostrar: as feitas depois da
 * carteira anterior publicada, até o dia (sem carteira anterior, só as do próprio dia). As mais
 * antigas continuam visíveis na página de Boletas.
 */
export async function boletasInWindow(classId: string, previousDate: string | null, date: string) {
  const rows = await prisma.boleta.findMany({
    where: {
      classId,
      status: 'registrada',
      tradeDate: previousDate ? { gt: day(previousDate), lte: day(date) } : day(date),
    },
    orderBy: [{ tradeDate: 'asc' }, { recordedAt: 'asc' }],
  });
  if (rows.length === 0) return [];
  const names = await prisma.instrumentVersion.findMany({
    where: {
      instrumentId: { in: [...new Set(rows.map((row) => row.instrumentId))] },
      knownTo: null,
      validTo: null,
    },
    select: { instrumentId: true, name: true },
  });
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind as 'compra' | 'venda',
    tradeDate: row.tradeDate.toISOString().slice(0, 10),
    instrumentId: row.instrumentId,
    instrumentName: names.find((item) => item.instrumentId === row.instrumentId)?.name ?? null,
    quantity: Number(row.quantity),
    unitPrice: Number(row.unitPrice),
    description: row.description,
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
