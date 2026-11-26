import { Prisma } from '@prisma/client';

import { prisma } from '@shared/database/prisma';
import { closeWorkItemByKey, openWorkItem } from '@shared/database/workQueue';

import type { PlannedFact } from '../utils/legacyCreditLoad';
import {
  SERVICER_QUEUE_AREA,
  SERVICER_QUEUE_DESKS,
  SERVICER_QUEUE_ORIGIN,
  type KnownCredit,
  type PendencyDraft,
  type PlannedServicerFact,
  type ServicerFinding,
} from '../utils/servicerIngestion';
import type { ColumnMapping } from '../utils/servicerSheet';

import { applyVehicle, createBatch, inTransaction } from './creditRepository';

/**
 * A ingestão do arquivo mensal da servicer (etapa 3): o que o sistema sabe das CCIs, o lote com o
 * arquivo bruto e o mapeamento confirmado, os fatos novos e as pendências na fila de Atividades.
 * Só se acrescenta (ADR 0004): um fato corrigido fecha o conhecimento do anterior e abre outro.
 */

export const SERVICER_SOURCE = 'servicer';

const toJson = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const isoDay = (date: Date | null) => (date ? date.toISOString().slice(0, 10) : null);
const dec = (value: { toNumber(): number } | null) => (value === null ? null : value.toNumber());

/** O arquivo de um lote: o bruto pelo hash e o leiaute que quem enviou confirmou. */
export interface ServicerBatchFile {
  name: string;
  sha256: string;
  size: number;
  /** O campo → a coluna que o alimenta, confirmado no envio. */
  mapping: ColumnMapping;
  headersSignature: string;
  /** Opções do envio que mudam o resultado (a data-base informada, o veículo padrão). */
  options: { dataBase: string | null; defaultVehicle: string | null };
}

/* -------------------------------------------- o que o sistema sabe -------------------------------------------- */

/** Todas as CCIs com fato da servicer, com os fatos abertos, as correções e os identificadores. */
export async function knownCredits(knownAt: Date): Promise<KnownCredit[]> {
  const known = {
    knownFrom: { lte: knownAt },
    OR: [{ knownTo: null }, { knownTo: { gt: knownAt } }],
  };
  const [instruments, vehicleRows] = await Promise.all([
    prisma.instrument.findMany({
      // As CCIs do cadastro, tenham ou não fato da servicer: a CCI recém-cadastrada ainda não tem
      // nenhum, e é justamente a que o arquivo precisa casar.
      where: {
        OR: [
          { creditFacts: { some: known } },
          { versions: { some: { ...known, validTo: null, category: 'cci' } } },
        ],
      },
      include: {
        versions: { where: { ...known }, select: { name: true, validTo: true }, take: 1 },
        identifiers: { where: known, select: { kind: true, value: true, source: true } },
        creditFacts: { where: known, orderBy: { dataBase: 'desc' } },
        creditCorrections: { where: known, orderBy: { knownFrom: 'asc' } },
      },
    }),
    prisma.creditVehicleVersion.findMany({
      where: { ...known, validTo: null },
      select: { vehicleId: true, name: true },
    }),
  ]);
  const vehicles = new Map(vehicleRows.map((v) => [v.vehicleId, v.name]));

  return instruments.map((instrument) => ({
    instrumentId: instrument.id,
    name: instrument.versions[0]?.name ?? instrument.id,
    identifiers: instrument.identifiers,
    active: instrument.versions[0] ? instrument.versions[0].validTo === null : false,
    corrections: instrument.creditCorrections.flatMap((c) =>
      typeof c.value === 'string' || typeof c.value === 'number'
        ? [{ field: c.field as KnownCredit['corrections'][number]['field'], value: c.value }]
        : [],
    ),
    facts: instrument.creditFacts.map((fact): PlannedFact => ({
      dataBase: isoDay(fact.dataBase) as string,
      vehicle: fact.vehicleId ? (vehicles.get(fact.vehicleId) ?? null) : null,
      debtorName: fact.debtorName,
      balance: fact.balance.toNumber(),
      collateralValue: dec(fact.collateralValue),
      overdueAmount: dec(fact.overdueAmount),
      daysPastDue: fact.daysPastDue,
      paidInstallments: fact.paidInstallments,
      totalInstallments: fact.totalInstallments,
      rate: dec(fact.rate),
      indexer: fact.indexer,
      duration: dec(fact.duration),
      maturity: isoDay(fact.maturity),
      issuedMonth: fact.issuedMonth,
      issuedAmount: dec(fact.issuedAmount),
      purpose: fact.purpose,
      behavior: Array.isArray(fact.behavior) ? (fact.behavior as number[]) : null,
      amortization: fact.amortization,
      details: (fact.details ?? {}) as PlannedFact['details'],
    })),
  }));
}

export async function knownVehicleNames(knownAt: Date): Promise<string[]> {
  const rows = await prisma.creditVehicleVersion.findMany({
    where: {
      knownFrom: { lte: knownAt },
      OR: [{ knownTo: null }, { knownTo: { gt: knownAt } }],
      validTo: null,
    },
    select: { name: true },
  });
  return rows.map((row) => row.name);
}

/** Quais destas chaves de pendência estão abertas na fila agora. */
export async function openPendencyKeys(keys: readonly string[]): Promise<Set<string>> {
  if (keys.length === 0) return new Set();
  const rows = await prisma.queueItem.findMany({
    where: {
      origin: SERVICER_QUEUE_ORIGIN,
      openDedupeKey: { in: [...keys] },
    },
    select: { openDedupeKey: true },
  });
  return new Set(rows.flatMap((r) => (r.openDedupeKey ? [r.openDedupeKey] : [])));
}

/** As CCIs que a servicer deixou de trazer e ainda esperam a decisão do analista (pendência aberta). */
export async function absentInstrumentIds(): Promise<Set<string>> {
  const rows = await prisma.queueItem.findMany({
    where: {
      origin: SERVICER_QUEUE_ORIGIN,
      kind: 'cci_ausente_no_arquivo',
      status: { in: ['OPEN', 'IN_PROGRESS', 'WAITING'] },
    },
    select: { subjectId: true },
  });
  return new Set(rows.flatMap((r) => (r.subjectId ? [r.subjectId] : [])));
}

/** As pendências abertas de uma CCI (da fila da mesa de crédito), da mais antiga para a mais nova. */
export async function openPendenciesOf(instrumentId: string) {
  const rows = await prisma.queueItem.findMany({
    where: {
      origin: SERVICER_QUEUE_ORIGIN,
      subjectId: instrumentId,
      status: { in: ['OPEN', 'IN_PROGRESS', 'WAITING'] },
    },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      kind: true,
      title: true,
      description: true,
      dueDate: true,
      status: true,
      createdAt: true,
    },
  });
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind,
    title: row.title,
    description: row.description,
    dueDate: isoDay(row.dueDate),
    status: row.status,
    createdAt: row.createdAt.toISOString(),
  }));
}

/* ------------------------------------------------ lotes ------------------------------------------------ */

export interface ServicerBatchRow {
  id: string;
  referenceDate: string;
  importedAt: string;
  importedBy: string | null;
  files: ServicerBatchFile[];
  counts: Record<string, unknown>;
  findings: ServicerFinding[];
}

const toBatch = (row: {
  id: string;
  referenceDate: Date;
  importedAt: Date;
  importedBy: string | null;
  files: unknown;
  counts: unknown;
  findings: unknown;
}): ServicerBatchRow => ({
  id: row.id,
  referenceDate: isoDay(row.referenceDate) as string,
  importedAt: row.importedAt.toISOString(),
  importedBy: row.importedBy,
  files: row.files as ServicerBatchFile[],
  counts: row.counts as Record<string, unknown>,
  findings: row.findings as ServicerFinding[],
});

export async function listServicerBatches(limit: number): Promise<ServicerBatchRow[]> {
  const rows = await prisma.creditImportBatch.findMany({
    where: { source: SERVICER_SOURCE },
    orderBy: { importedAt: 'desc' },
    take: limit,
  });
  return rows.map(toBatch);
}

export async function servicerBatchById(id: string): Promise<ServicerBatchRow | null> {
  const row = await prisma.creditImportBatch.findFirst({ where: { id, source: SERVICER_SOURCE } });
  return row ? toBatch(row) : null;
}

/** O mapeamento que o último envio com este leiaute (assinatura das colunas) confirmou. */
export async function lastMappingFor(signature: string): Promise<ColumnMapping | null> {
  const rows = await prisma.creditImportBatch.findMany({
    where: { source: SERVICER_SOURCE },
    orderBy: { importedAt: 'desc' },
    take: 50,
    select: { files: true },
  });
  for (const row of rows) {
    const file = (row.files as unknown as ServicerBatchFile[]).find(
      (f) => f.headersSignature === signature,
    );
    if (file) return file.mapping;
  }
  return null;
}

/* ------------------------------------------------ gravação ------------------------------------------------ */

export interface ApplyServicerResult {
  batchId: string;
  facts: { opened: number; closed: number };
  vehiclesOpened: number;
  pendenciesOpened: number;
  pendenciesResolved: number;
}

/**
 * Grava o lote: os veículos novos, os fatos que mudaram (o da data-base que já existia fecha o
 * conhecimento, e o novo abre), as pendências na fila de Atividades e a baixa das que o arquivo
 * resolveu. Tudo numa transação: o lote nunca fica pela metade.
 */
export async function applyServicerPlan(input: {
  referenceDate: string;
  file: ServicerBatchFile;
  counts: Record<string, unknown>;
  findings: readonly ServicerFinding[];
  items: readonly PlannedServicerFact[];
  newVehicles: readonly string[];
  pendencies: readonly PendencyDraft[];
  resolvedKeys: readonly string[];
  dueDate: string;
  importedBy: string | null;
  now: Date;
}): Promise<ApplyServicerResult> {
  return inTransaction(async (tx) => {
    const batchId = await createBatch(tx, {
      source: SERVICER_SOURCE,
      referenceDate: input.referenceDate,
      files: [input.file],
      counts: input.counts,
      findings: input.findings,
      importedBy: input.importedBy,
      now: input.now,
    });

    const vehicleIds = new Map<string, string>();
    let vehiclesOpened = 0;
    for (const name of input.newVehicles) {
      const outcome = await applyVehicle(
        tx,
        { name, fundCnpj: null, notes: null, contracts: 0 },
        null,
        SERVICER_SOURCE,
        input.referenceDate,
        input.now,
      );
      vehicleIds.set(name.toLowerCase(), outcome.vehicleId);
      if (outcome.opened) vehiclesOpened += 1;
    }
    const existingVehicles = await tx.creditVehicleVersion.findMany({
      where: { knownTo: null, validTo: null },
      select: { vehicleId: true, name: true },
    });
    for (const v of existingVehicles) vehicleIds.set(v.name.toLowerCase(), v.vehicleId);

    let opened = 0;
    let closed = 0;
    for (const item of input.items) {
      if (!item.changed) continue;
      const fact = item.fact;
      const where = {
        instrumentId: item.instrumentId,
        dataBase: day(fact.dataBase),
        knownTo: null,
      };
      closed += (await tx.creditContractFact.updateMany({ where, data: { knownTo: input.now } }))
        .count;
      await tx.creditContractFact.create({
        data: {
          instrumentId: item.instrumentId,
          batchId,
          vehicleId: fact.vehicle ? (vehicleIds.get(fact.vehicle.toLowerCase()) ?? null) : null,
          dataBase: day(fact.dataBase),
          source: SERVICER_SOURCE,
          debtorName: fact.debtorName,
          balance: fact.balance,
          collateralValue: fact.collateralValue,
          overdueAmount: fact.overdueAmount,
          daysPastDue: fact.daysPastDue,
          paidInstallments: fact.paidInstallments,
          totalInstallments: fact.totalInstallments,
          rate: fact.rate,
          indexer: fact.indexer,
          duration: fact.duration,
          maturity: fact.maturity ? day(fact.maturity) : null,
          issuedMonth: fact.issuedMonth,
          issuedAmount: fact.issuedAmount,
          purpose: fact.purpose,
          behavior: fact.behavior ? toJson(fact.behavior) : Prisma.DbNull,
          amortization: fact.amortization,
          details: toJson(fact.details),
          knownFrom: input.now,
        },
      });
      opened += 1;
    }

    let pendenciesOpened = 0;
    for (const draft of input.pendencies) {
      const before = await tx.queueItem.findUnique({ where: { openDedupeKey: draft.dedupeKey } });
      await openWorkItem(
        tx,
        {
          origin: SERVICER_QUEUE_ORIGIN,
          kind: draft.kind,
          title: draft.title,
          description: draft.description,
          areaSlug: SERVICER_QUEUE_AREA,
          deskSlugs: SERVICER_QUEUE_DESKS,
          priority: 'MEDIUM',
          dueDate: input.dueDate,
          subjectType: 'lastro',
          subjectId: draft.subjectId,
          subjectLabel: draft.subjectLabel,
          fundId: null,
          details: draft.details,
          sourceRef: { modulo: 'lastros', lote: batchId },
          dedupeKey: draft.dedupeKey,
        },
        input.importedBy,
        input.now,
      );
      if (!before) pendenciesOpened += 1;
    }

    let pendenciesResolved = 0;
    for (const key of input.resolvedKeys) {
      const done = await closeWorkItemByKey(tx, {
        dedupeKey: key,
        status: 'RESOLVED',
        comment: 'Resolvido pelo arquivo mais recente da servicer.',
        actorId: input.importedBy,
        now: input.now,
      });
      if (done) pendenciesResolved += 1;
    }

    return {
      batchId,
      facts: { opened, closed },
      vehiclesOpened,
      pendenciesOpened,
      pendenciesResolved,
    };
  });
}
