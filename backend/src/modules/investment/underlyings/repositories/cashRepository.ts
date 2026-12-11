import { prisma } from '@shared/database/prisma';

import type { KnownCashFact, PaymentFinding, PaymentLayout } from '../utils/creditPayments';
import { PAYMENT_LAYOUTS } from '../utils/creditPayments';

import { createBatch, inTransaction } from './creditRepository';

/**
 * Os pagamentos da carteira de crédito (tabela `credit_cash_facts`): o recebido por mês e a safra de
 * vencimento por veículo. Só se acrescenta (ADR 0004): um mês que o arquivo traz de novo fecha o
 * conhecimento da linha e abre outra, e o mesmo arquivo duas vezes não muda nada.
 */

export const PAYMENT_SOURCES = {
  parcelas: 'pagamentos_parcelas',
  mensal: 'pagamentos_mensal',
} as const satisfies Record<PaymentLayout, string>;
const SOURCE_LIST: string[] = PAYMENT_LAYOUTS.map((layout) => PAYMENT_SOURCES[layout]);

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const isoDay = (date: Date | null) => (date ? date.toISOString().slice(0, 10) : null);
const dec = (value: { toNumber(): number } | null) => (value === null ? null : value.toNumber());

/** O arquivo de um lote: o bruto pelo hash e o leiaute que quem enviou confirmou. */
export interface PaymentBatchFile {
  name: string;
  sha256: string;
  size: number;
  layout: PaymentLayout;
  /** O campo → a coluna que o alimenta, confirmado no envio. */
  mapping: Record<string, string>;
  headersSignature: string;
  /** A data-base informada no envio, quando o arquivo não a traz. */
  options: { asOf: string | null };
}

export interface PaymentBatchRow {
  id: string;
  referenceDate: string;
  importedAt: string;
  importedBy: string | null;
  files: PaymentBatchFile[];
  counts: Record<string, unknown>;
  findings: { code: string; contractCode: string | null; message: string }[];
}

const toBatch = (row: {
  id: string;
  referenceDate: Date;
  importedAt: Date;
  importedBy: string | null;
  files: unknown;
  counts: unknown;
  findings: unknown;
}): PaymentBatchRow => ({
  id: row.id,
  referenceDate: isoDay(row.referenceDate) as string,
  importedAt: row.importedAt.toISOString(),
  importedBy: row.importedBy,
  files: row.files as PaymentBatchFile[],
  counts: row.counts as Record<string, unknown>,
  findings: row.findings as PaymentBatchRow['findings'],
});

/** Os veículos de crédito conhecidos hoje: nome em minúsculas → id. */
export async function vehicleIdsByName(knownAt: Date): Promise<Map<string, string>> {
  const rows = await prisma.creditVehicleVersion.findMany({
    where: {
      knownFrom: { lte: knownAt },
      OR: [{ knownTo: null }, { knownTo: { gt: knownAt } }],
      validTo: null,
    },
    select: { vehicleId: true, name: true },
  });
  return new Map(rows.map((row) => [row.name.toLowerCase(), row.vehicleId]));
}

/** O veículo de cada CCI pelo código (servicer ou CETIP), pelo fato mais recente dela. */
export async function vehicleNameByCode(): Promise<Map<string, string>> {
  const rows = await prisma.instrumentIdentifier.findMany({
    where: {
      kind: { in: ['rotulo_fonte', 'cetip'] },
      knownTo: null,
      instrument: { creditFacts: { some: { knownTo: null, vehicleId: { not: null } } } },
    },
    select: {
      value: true,
      instrument: {
        select: {
          creditFacts: {
            where: { knownTo: null, vehicleId: { not: null } },
            orderBy: { dataBase: 'desc' },
            take: 1,
            select: {
              vehicle: {
                select: {
                  versions: { where: { knownTo: null, validTo: null }, select: { name: true } },
                },
              },
            },
          },
        },
      },
    },
  });
  const out = new Map<string, string>();
  for (const row of rows) {
    const name = row.instrument.creditFacts[0]?.vehicle?.versions[0]?.name;
    if (name) out.set(row.value.toUpperCase().replace(/[^A-Z0-9]/g, ''), name);
  }
  return out;
}

/** Os fatos de pagamento abertos (conhecidos hoje), de todos os veículos. */
export async function openCashFacts(): Promise<KnownCashFact[]> {
  const rows = await prisma.creditCashFact.findMany({
    where: { knownTo: null },
    select: {
      vehicleId: true,
      month: true,
      received: true,
      vintagePaid: true,
      vintageOverdue: true,
      vehicle: {
        select: { versions: { where: { knownTo: null, validTo: null }, select: { name: true } } },
      },
    },
    orderBy: [{ month: 'asc' }],
  });
  return rows.map((row) => ({
    vehicleId: row.vehicleId,
    vehicle: row.vehicle.versions[0]?.name ?? row.vehicleId,
    month: (isoDay(row.month) as string).slice(0, 7),
    received: dec(row.received),
    vintagePaid: dec(row.vintagePaid),
    vintageOverdue: dec(row.vintageOverdue),
  }));
}

export async function listPaymentBatches(limit: number): Promise<PaymentBatchRow[]> {
  const rows = await prisma.creditImportBatch.findMany({
    where: { source: { in: SOURCE_LIST } },
    orderBy: { importedAt: 'desc' },
    take: limit,
  });
  return rows.map(toBatch);
}

export async function paymentBatchById(id: string): Promise<PaymentBatchRow | null> {
  const row = await prisma.creditImportBatch.findFirst({
    where: { id, source: { in: SOURCE_LIST } },
  });
  return row ? toBatch(row) : null;
}

/** O mapeamento que o último envio com este leiaute (assinatura das colunas) confirmou. */
export async function lastPaymentMappingFor(
  signature: string,
  layout: PaymentLayout,
): Promise<Record<string, string> | null> {
  const rows = await prisma.creditImportBatch.findMany({
    where: { source: PAYMENT_SOURCES[layout] },
    orderBy: { importedAt: 'desc' },
    take: 50,
    select: { files: true },
  });
  for (const row of rows) {
    const file = (row.files as unknown as PaymentBatchFile[]).find(
      (f) => f.headersSignature === signature,
    );
    if (file) return file.mapping;
  }
  return null;
}

export interface ApplyPaymentsResult {
  batchId: string;
  facts: { opened: number; closed: number };
}

/**
 * Grava o lote: o fato que já existia para o veículo e mês fecha o conhecimento, e o novo abre. Tudo
 * numa transação, o lote nunca fica pela metade.
 */
export async function applyPayments(input: {
  layout: PaymentLayout;
  referenceDate: string;
  file: PaymentBatchFile;
  counts: Record<string, unknown>;
  findings: readonly PaymentFinding[];
  changed: readonly {
    vehicleId: string;
    month: string;
    received: number | null;
    vintagePaid: number | null;
    vintageOverdue: number | null;
  }[];
  asOf: string | null;
  importedBy: string | null;
  now: Date;
}): Promise<ApplyPaymentsResult> {
  return inTransaction(async (tx) => {
    const batchId = await createBatch(tx, {
      source: PAYMENT_SOURCES[input.layout],
      referenceDate: input.referenceDate,
      files: [input.file],
      counts: input.counts,
      findings: input.findings.map((f) => ({
        code: f.code,
        contractCode: null,
        message: f.line === null ? f.message : `Linha ${f.line}: ${f.message}`,
      })),
      importedBy: input.importedBy,
      now: input.now,
    });
    let opened = 0;
    let closed = 0;
    for (const fact of input.changed) {
      const month = day(`${fact.month}-01`);
      closed += (
        await tx.creditCashFact.updateMany({
          where: { vehicleId: fact.vehicleId, month, knownTo: null },
          data: { knownTo: input.now },
        })
      ).count;
      await tx.creditCashFact.create({
        data: {
          vehicleId: fact.vehicleId,
          batchId,
          month,
          received: fact.received,
          vintagePaid: fact.vintagePaid,
          vintageOverdue: fact.vintageOverdue,
          asOf: input.asOf ? day(input.asOf) : null,
          source: PAYMENT_SOURCES[input.layout],
          knownFrom: input.now,
        },
      });
      opened += 1;
    }
    return { batchId, facts: { opened, closed } };
  });
}
