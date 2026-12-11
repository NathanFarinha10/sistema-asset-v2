import { prisma } from '@shared/database/prisma';

/**
 * A captação registrada (`fund_capital_flows`): só se acrescenta; o erro se anula com motivo. O
 * condomínio e as classes vêm do Cadastro, só para leitura.
 */

const isoDay = (date: Date) => date.toISOString().slice(0, 10);
const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

export interface FundInfo {
  id: string;
  name: string;
  condominium: string | null;
  classes: { id: string; name: string; closedOn: string | null }[];
}

/** O fundo como vale hoje no Cadastro: nome, condomínio e as classes (com a data de encerramento). */
export async function fundInfo(fundId: string): Promise<FundInfo | null> {
  const fund = await prisma.fund.findUnique({
    where: { id: fundId },
    select: {
      id: true,
      versions: {
        where: { knownTo: null, validTo: null },
        select: { name: true, condominium: true },
        take: 1,
      },
      classes: {
        select: {
          id: true,
          versions: {
            where: { knownTo: null },
            orderBy: { validFrom: 'desc' },
            select: { name: true, validTo: true },
            take: 1,
          },
        },
      },
    },
  });
  if (!fund) return null;
  return {
    id: fund.id,
    name: fund.versions[0]?.name ?? fund.id,
    condominium: fund.versions[0]?.condominium ?? null,
    classes: fund.classes.map((c) => ({
      id: c.id,
      name: c.versions[0]?.name ?? c.id,
      closedOn: c.versions[0]?.validTo ? isoDay(c.versions[0].validTo) : null,
    })),
  };
}

export interface FlowRow {
  id: string;
  fundId: string;
  classId: string;
  className: string | null;
  kind: string;
  channel: string;
  offering: string | null;
  /** A data de liquidação. */
  date: string;
  requestDate: string | null;
  amount: number;
  quotas: number | null;
  source: string;
  note: string | null;
  createdBy: string | null;
  createdAt: string;
  annulledAt: string | null;
  annulReason: string | null;
}

type Row = Awaited<ReturnType<typeof prisma.fundCapitalFlow.findMany>>[number];

const toRow = (row: Row, classNames: ReadonlyMap<string, string>): FlowRow => ({
  id: row.id,
  fundId: row.fundId,
  classId: row.classId,
  className: classNames.get(row.classId) ?? null,
  kind: row.kind,
  channel: row.channel,
  offering: row.offering,
  date: isoDay(row.flowDate),
  requestDate: row.requestDate ? isoDay(row.requestDate) : null,
  amount: row.amount.toNumber(),
  quotas: row.quotas ? row.quotas.toNumber() : null,
  source: row.source,
  note: row.note,
  createdBy: row.createdBy,
  createdAt: row.createdAt.toISOString(),
  annulledAt: row.annulledAt ? row.annulledAt.toISOString() : null,
  annulReason: row.annulReason,
});

/** Os lançamentos do fundo, do mais novo para o mais antigo, com os anulados marcados. */
export async function flowsOfFund(
  fundId: string,
  classNames: ReadonlyMap<string, string>,
): Promise<FlowRow[]> {
  const rows = await prisma.fundCapitalFlow.findMany({
    where: { fundId },
    orderBy: [{ flowDate: 'desc' }, { createdAt: 'desc' }],
  });
  return rows.map((row) => toRow(row, classNames));
}

export async function findFlow(id: string) {
  const row = await prisma.fundCapitalFlow.findUnique({ where: { id } });
  return row
    ? {
        id: row.id,
        fundId: row.fundId,
        annulledAt: row.annulledAt,
        kind: row.kind,
        date: isoDay(row.flowDate),
        amount: row.amount.toNumber(),
      }
    : null;
}

export async function createFlow(input: {
  fundId: string;
  classId: string;
  kind: string;
  channel: string;
  offering: string | null;
  date: string;
  requestDate: string | null;
  amount: number;
  quotas: number | null;
  note: string | null;
  createdBy: string | null;
}): Promise<string> {
  const created = await prisma.fundCapitalFlow.create({
    data: {
      fundId: input.fundId,
      classId: input.classId,
      kind: input.kind,
      channel: input.channel,
      offering: input.offering,
      flowDate: day(input.date),
      requestDate: input.requestDate ? day(input.requestDate) : null,
      amount: input.amount,
      quotas: input.quotas,
      source: 'manual',
      note: input.note,
      createdBy: input.createdBy,
    },
    select: { id: true },
  });
  return created.id;
}

export async function annulFlow(id: string, reason: string, by: string | null, now: Date) {
  await prisma.fundCapitalFlow.update({
    where: { id },
    data: { annulledAt: now, annulledBy: by, annulReason: reason },
  });
}
