import { Prisma } from '@prisma/client';

import { prisma } from '@shared/database/prisma';

import type { SeriesFact } from '../utils/creditSeries';
import type {
  CreditFinding,
  PlannedContract,
  PlannedVehicle,
  RegistryInstrument,
} from '../utils/legacyCreditLoad';

/**
 * Os lastros de crédito (tabelas `credit_*`; pacote gestao-de-ccis). Só se acrescenta: reimportar
 * fecha o conhecimento (`known_to`) do que mudou e abre o novo, nunca apaga (ADR 0004). Um arquivo
 * igual ao que o sistema já sabe não muda nada.
 */

type Tx = Prisma.TransactionClient;

const toJson = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const isoDay = (date: Date | null) => (date ? date.toISOString().slice(0, 10) : null);
const dec = (value: { toNumber(): number } | null) => (value === null ? null : value.toNumber());

/** O valor com as chaves em ordem: o JSONB do banco não guarda a ordem em que gravamos. */
function stable(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stable);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, v]) => [key, stable(v)]),
    );
  }
  return value;
}
const same = (a: unknown, b: unknown) => JSON.stringify(stable(a)) === JSON.stringify(stable(b));

const knownWhere = (knownAt: Date) => ({
  knownFrom: { lte: knownAt },
  OR: [{ knownTo: null }, { knownTo: { gt: knownAt } }],
});

export const inTransaction = <T>(fn: (tx: Tx) => Promise<T>): Promise<T> =>
  prisma.$transaction(fn, { timeout: 60_000 });

/* ---------------------------------------- casamento com o cadastro ---------------------------------------- */

/** As CCIs que o cadastro já tem, com os identificadores vigentes. */
export async function registryOfCcis(): Promise<RegistryInstrument[]> {
  const versions = await prisma.instrumentVersion.findMany({
    where: { category: 'cci', knownTo: null, validTo: null },
    select: {
      instrumentId: true,
      name: true,
      category: true,
      instrument: {
        select: {
          identifiers: {
            where: { knownTo: null },
            select: { kind: true, value: true, source: true },
          },
        },
      },
    },
  });
  return versions.map((v) => ({
    id: v.instrumentId,
    name: v.name,
    category: v.category,
    identifiers: v.instrument.identifiers,
  }));
}

/** O fundo da plataforma de cada CNPJ. */
export async function fundIdsByCnpj(cnpjs: readonly string[]): Promise<Map<string, string>> {
  if (cnpjs.length === 0) return new Map();
  const rows = await prisma.fund.findMany({
    where: { cnpj: { in: [...cnpjs] } },
    select: { id: true, cnpj: true },
  });
  return new Map(rows.map((row) => [row.cnpj, row.id]));
}

/* ------------------------------------------------ lotes ------------------------------------------------ */

export interface BatchFile {
  name: string;
  sha256: string;
  size: number;
}

/**
 * O ÚLTIMO lote da fonte, se ele tem exatamente estes arquivos (mesmos nomes e hashes) e a mesma
 * versão do planejador. Só o último conta: reimportar um arquivo antigo depois de um mais novo é
 * uma mudança e abre um lote novo.
 */
export async function findBatchWithFiles(
  source: string,
  files: readonly BatchFile[],
  planVersion: string,
) {
  const key = (list: readonly { name: string; sha256: string }[]) =>
    JSON.stringify(
      list.map((f) => [f.name, f.sha256]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
    );
  const latest = await prisma.creditImportBatch.findFirst({
    where: { source },
    orderBy: { importedAt: 'desc' },
    select: { id: true, files: true, counts: true },
  });
  if (!latest) return null;
  if ((latest.counts as { planVersion?: string } | null)?.planVersion !== planVersion) return null;
  return key(latest.files as unknown as BatchFile[]) === key(files) ? latest : null;
}

export async function createBatch(
  tx: Tx,
  input: {
    source: string;
    referenceDate: string;
    files: readonly BatchFile[];
    counts: unknown;
    findings: readonly CreditFinding[];
    importedBy: string | null;
    now: Date;
  },
): Promise<string> {
  const batch = await tx.creditImportBatch.create({
    data: {
      source: input.source,
      referenceDate: day(input.referenceDate),
      files: toJson(input.files),
      counts: toJson(input.counts),
      findings: toJson(input.findings),
      importedAt: input.now,
      importedBy: input.importedBy,
    },
    select: { id: true },
  });
  return batch.id;
}

/* ----------------------------------------------- veículos ----------------------------------------------- */

export interface VehicleOutcome {
  vehicleId: string;
  /** Abriu uma versão nova (veículo novo ou fundo mudou). */
  opened: boolean;
  closed: boolean;
}

/**
 * O veículo pelo nome. Se não existe, cria; se o fundo ligado mudou, fecha o conhecimento da versão
 * e abre outra. O vínculo que alguém já fez à mão nunca é desfeito por uma carga que não traz fundo.
 */
export async function applyVehicle(
  tx: Tx,
  vehicle: PlannedVehicle,
  fundId: string | null,
  source: string,
  validFrom: string,
  now: Date,
): Promise<VehicleOutcome> {
  const versions = await tx.creditVehicleVersion.findMany({
    where: { knownTo: null, name: { equals: vehicle.name, mode: 'insensitive' } },
    select: { id: true, vehicleId: true, fundId: true },
  });
  const current = versions[0];
  if (!current) {
    const created = await tx.creditVehicle.create({ data: {}, select: { id: true } });
    await tx.creditVehicleVersion.create({
      data: {
        vehicleId: created.id,
        name: vehicle.name,
        fundId,
        notes: vehicle.notes,
        source,
        validFrom: day(validFrom),
        knownFrom: now,
      },
    });
    return { vehicleId: created.id, opened: true, closed: false };
  }
  if (fundId && current.fundId !== fundId) {
    await tx.creditVehicleVersion.update({
      where: { id: current.id },
      data: { knownTo: now, validTo: day(validFrom) },
    });
    await tx.creditVehicleVersion.create({
      data: {
        vehicleId: current.vehicleId,
        name: vehicle.name,
        fundId,
        notes: vehicle.notes,
        source,
        validFrom: day(validFrom),
        knownFrom: now,
      },
    });
    return { vehicleId: current.vehicleId, opened: true, closed: true };
  }
  return { vehicleId: current.vehicleId, opened: false, closed: false };
}

/* ------------------------------------------------ contratos ------------------------------------------------ */

export interface ContractOutcome {
  facts: { opened: number; closed: number };
  corrections: { opened: number; closed: number };
  executions: { opened: number };
  analysis: { opened: number; closed: number };
  collaterals: { opened: number; closed: number };
  transfers: { opened: number };
}

const factCanonical = (fact: {
  vehicleId: string | null;
  debtorName: string | null;
  balance: number;
  collateralValue: number | null;
  overdueAmount: number | null;
  daysPastDue: number | null;
  paidInstallments: number | null;
  totalInstallments: number | null;
  rate: number | null;
  indexer: string | null;
  duration: number | null;
  maturity: string | null;
  issuedMonth: string | null;
  issuedAmount: number | null;
  purpose: string | null;
  behavior: unknown;
  amortization: string | null;
  details: unknown;
}) => ({
  ...fact,
  rate: fact.rate === null ? null : Math.round(fact.rate * 10_000) / 10_000,
  duration: fact.duration === null ? null : Math.round(fact.duration * 10_000) / 10_000,
});

/**
 * Aplica uma CCI: o fato da data-base (se mudou, fecha o conhecimento do antigo e abre o novo), as
 * correções do analista vindas do sistema anterior (as manuais nunca são tocadas) e os marcos de
 * execução (só se acrescenta; o que mudou é estornado, nunca apagado).
 */
export async function applyContract(
  tx: Tx,
  instrumentId: string,
  batchId: string,
  vehicleId: string | null,
  contract: PlannedContract,
  source: string,
  now: Date,
): Promise<ContractOutcome> {
  const outcome: ContractOutcome = {
    facts: { opened: 0, closed: 0 },
    corrections: { opened: 0, closed: 0 },
    executions: { opened: 0 },
    analysis: { opened: 0, closed: 0 },
    collaterals: { opened: 0, closed: 0 },
    transfers: { opened: 0 },
  };
  const { fact } = contract;

  // O fato da data-base.
  {
    const open = await tx.creditContractFact.findMany({
      where: { instrumentId, dataBase: day(fact.dataBase), knownTo: null },
    });
    const next = factCanonical({
      vehicleId,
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
      maturity: fact.maturity,
      issuedMonth: fact.issuedMonth,
      issuedAmount: fact.issuedAmount,
      purpose: fact.purpose,
      behavior: fact.behavior,
      amortization: fact.amortization,
      details: fact.details,
    });
    const previous = open[0]
      ? factCanonical({
          vehicleId: open[0].vehicleId,
          debtorName: open[0].debtorName,
          balance: open[0].balance.toNumber(),
          collateralValue: dec(open[0].collateralValue),
          overdueAmount: dec(open[0].overdueAmount),
          daysPastDue: open[0].daysPastDue,
          paidInstallments: open[0].paidInstallments,
          totalInstallments: open[0].totalInstallments,
          rate: dec(open[0].rate),
          indexer: open[0].indexer,
          duration: dec(open[0].duration),
          maturity: isoDay(open[0].maturity),
          issuedMonth: open[0].issuedMonth,
          issuedAmount: dec(open[0].issuedAmount),
          purpose: open[0].purpose,
          behavior: open[0].behavior,
          amortization: open[0].amortization,
          details: open[0].details,
        })
      : null;
    if (!previous || !same(previous, next)) {
      if (open.length > 0) {
        await tx.creditContractFact.updateMany({
          where: { instrumentId, dataBase: day(fact.dataBase), knownTo: null },
          data: { knownTo: now },
        });
        outcome.facts.closed = open.length;
      }
      await tx.creditContractFact.create({
        data: {
          instrumentId,
          batchId,
          vehicleId,
          dataBase: day(fact.dataBase),
          source,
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
          knownFrom: now,
        },
      });
      outcome.facts.opened = 1;
    }
  }

  // As correções do analista que vieram do sistema anterior. As lançadas à mão não são tocadas.
  {
    const open = await tx.creditFieldCorrection.findMany({
      where: { instrumentId, knownTo: null, source },
      orderBy: { field: 'asc' },
    });
    const canonicalOld = open.map((c) => [c.field, c.value]);
    const canonicalNew = [...contract.corrections]
      .sort((a, b) => a.field.localeCompare(b.field))
      .map((c) => [c.field, c.value]);
    if (!same(canonicalOld, canonicalNew)) {
      if (open.length > 0) {
        await tx.creditFieldCorrection.updateMany({
          where: { instrumentId, knownTo: null, source },
          data: { knownTo: now },
        });
        outcome.corrections.closed = open.length;
      }
      for (const correction of contract.corrections) {
        await tx.creditFieldCorrection.create({
          data: {
            instrumentId,
            field: correction.field,
            value: toJson(correction.value),
            reason: correction.reason,
            source,
            validFrom: day(fact.dataBase),
            knownFrom: now,
          },
        });
        outcome.corrections.opened += 1;
      }
    }
  }

  // Os marcos de execução: só se acrescenta; o que mudou é estornado.
  {
    const events = await tx.creditExecutionEvent.findMany({
      where: { instrumentId, source },
      select: { id: true, stage: true, occurredOn: true, note: true, reversesId: true },
    });
    const reversed = new Set(events.map((e) => e.reversesId).filter((id): id is string => !!id));
    const active = events.filter((e) => !e.reversesId && !reversed.has(e.id));
    const canonicalOld = active
      .map((e) => [e.stage, isoDay(e.occurredOn), e.note])
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
    const canonicalNew = contract.executions
      .map((e) => [e.stage, e.date, e.note])
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
    if (!same(canonicalOld, canonicalNew)) {
      for (const old of active) {
        await tx.creditExecutionEvent.create({
          data: {
            instrumentId,
            stage: old.stage,
            occurredOn: old.occurredOn,
            note: 'Estorno: a carga trouxe outra etapa.',
            source,
            reversesId: old.id,
            recordedAt: now,
          },
        });
      }
      for (const event of contract.executions) {
        await tx.creditExecutionEvent.create({
          data: {
            instrumentId,
            stage: event.stage,
            occurredOn: event.date ? day(event.date) : null,
            note: event.note,
            source,
            recordedAt: now,
          },
        });
        outcome.executions.opened += 1;
      }
    }
  }

  // A análise que o analista fixou no sistema anterior. Só toca as decisões desta fonte: as
  // lançadas à mão (`manual`) nunca são fechadas por uma carga.
  {
    const open = await tx.creditAnalysisEntry.findMany({
      where: { instrumentId, knownTo: null, source },
      orderBy: [{ kind: 'asc' }, { key: 'asc' }],
    });
    const canonical = (list: { kind: string; key: string; value: unknown }[]) =>
      list
        .map((e) => [e.kind, e.key, e.value])
        .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
    if (!same(canonical(open), canonical(contract.analysis))) {
      for (const entry of open) {
        await tx.creditAnalysisEntry.update({ where: { id: entry.id }, data: { knownTo: now } });
        outcome.analysis.closed += 1;
      }
      for (const entry of contract.analysis) {
        // Uma decisão manual aberta do mesmo tipo e critério vale mais que a da carga.
        const manual = await tx.creditAnalysisEntry.findFirst({
          where: { instrumentId, kind: entry.kind, key: entry.key, knownTo: null },
          select: { id: true },
        });
        if (manual) continue;
        await tx.creditAnalysisEntry.create({
          data: {
            instrumentId,
            kind: entry.kind,
            key: entry.key,
            value: toJson(entry.value),
            reason: entry.reason,
            source,
            validFrom: day(entry.validFrom),
            knownFrom: now,
          },
        });
        outcome.analysis.opened += 1;
      }
    }
  }

  // O colateral e o imóvel. A linha lançada à mão não é tocada pela carga.
  if (contract.collateral) {
    const open = await tx.creditCollateral.findFirst({
      where: { instrumentId, knownTo: null },
      orderBy: { knownFrom: 'desc' },
    });
    if (!open || open.source === source) {
      const next = contract.collateral;
      const previous = open
        ? {
            hasRetention: open.hasRetention,
            initialRetained: open.initialRetained.toNumber(),
            targetLtv: dec(open.targetLtv),
            reviewMonths: open.reviewMonths,
            nextReview: isoDay(open.nextReview),
            forcedSaleValue: dec(open.forcedSaleValue),
            appraisalDate: isoDay(open.appraisalDate),
            state: open.state,
            location: open.location,
            typology: open.typology,
            areaM2: dec(open.areaM2),
            folderUrl: open.folderUrl,
          }
        : null;
      if (!previous || !same(previous, next)) {
        if (open) {
          await tx.creditCollateral.update({ where: { id: open.id }, data: { knownTo: now } });
          outcome.collaterals.closed += 1;
        }
        await tx.creditCollateral.create({
          data: {
            instrumentId,
            hasRetention: next.hasRetention,
            initialRetained: next.initialRetained,
            targetLtv: next.targetLtv,
            reviewMonths: next.reviewMonths,
            nextReview: next.nextReview ? day(next.nextReview) : null,
            forcedSaleValue: next.forcedSaleValue,
            appraisalDate: next.appraisalDate ? day(next.appraisalDate) : null,
            state: next.state,
            location: next.location,
            typology: next.typology,
            areaM2: next.areaM2,
            folderUrl: next.folderUrl,
            reason: 'Carga do sistema anterior.',
            source,
            validFrom: day(fact.dataBase),
            knownFrom: now,
          },
        });
        outcome.collaterals.opened += 1;
      }
    }
  }

  // Os repasses do sistema anterior: a carga só acrescenta o que ainda não existe (mesma data e
  // mesmo valor) e nunca estorna, porque o extrato mistura os da carga e os lançados à mão.
  if (contract.transfers.length > 0) {
    const existing = await tx.creditCollateralTransfer.findMany({
      where: { instrumentId, reversesId: null },
      select: { id: true, occurredOn: true, amount: true, reversedBy: { select: { id: true } } },
    });
    const keys = new Set(
      existing
        .filter((e) => e.reversedBy === null)
        .map((e) => `${isoDay(e.occurredOn)}|${e.amount.toNumber()}`),
    );
    for (const t of contract.transfers) {
      if (keys.has(`${t.date}|${t.amount}`)) continue;
      await tx.creditCollateralTransfer.create({
        data: {
          instrumentId,
          occurredOn: day(t.date),
          amount: t.amount,
          note: t.note,
          recordedAt: now,
        },
      });
      outcome.transfers.opened += 1;
    }
  }

  return outcome;
}

/* ------------------------------------------------- leitura ------------------------------------------------- */

export interface CreditRow {
  instrumentId: string;
  name: string;
  identifiers: { kind: string; value: string; source: string }[];
  fact: {
    id: string;
    dataBase: string;
    source: string;
    vehicleId: string | null;
    debtorName: string | null;
    balance: number;
    collateralValue: number | null;
    overdueAmount: number | null;
    daysPastDue: number | null;
    paidInstallments: number | null;
    totalInstallments: number | null;
    rate: number | null;
    indexer: string | null;
    duration: number | null;
    maturity: string | null;
    issuedMonth: string | null;
    issuedAmount: number | null;
    purpose: string | null;
    behavior: number[] | null;
    amortization: string | null;
    details: Record<string, unknown>;
    knownFrom: string;
  };
  corrections: {
    id: string;
    field: string;
    value: string | number;
    reason: string | null;
    source: string;
    validFrom: string;
    knownFrom: string;
  }[];
  executions: {
    id: string;
    stage: string;
    date: string | null;
    note: string | null;
    source: string;
    reversesId: string | null;
    recordedAt: string;
  }[];
  /** As decisões de análise vigentes em `knownAt` (uma por tipo e critério). */
  analysis: {
    id: string;
    kind: string;
    key: string;
    value: unknown;
    cleared: boolean;
    reason: string;
    source: string;
    validFrom: string;
    knownFrom: string;
    recordedBy: string | null;
    approvedBy: string | null;
  }[];
  /** Os parâmetros do colateral e os dados do imóvel vigentes, quando alguém os fixou. */
  collateral: CollateralRow | null;
  transfers: {
    id: string;
    date: string;
    amount: number;
    note: string | null;
    reversesId: string | null;
  }[];
}

export interface CollateralRow {
  id: string;
  hasRetention: boolean | null;
  initialRetained: number;
  targetLtv: number | null;
  reviewMonths: number | null;
  nextReview: string | null;
  forcedSaleValue: number | null;
  appraisalDate: string | null;
  state: string | null;
  location: string | null;
  typology: string | null;
  areaM2: number | null;
  folderUrl: string | null;
  reason: string | null;
  source: string;
  validFrom: string;
  knownFrom: string;
  recordedBy: string | null;
}

export interface VehicleRow {
  id: string;
  name: string;
  fundId: string | null;
  fundName: string | null;
}

/** Os veículos vigentes em `knownAt`, com o nome do fundo da plataforma quando há. */
export async function vehiclesAt(knownAt: Date): Promise<Map<string, VehicleRow>> {
  const versions = await prisma.creditVehicleVersion.findMany({
    where: { ...knownWhere(knownAt), validTo: null },
    select: { vehicleId: true, name: true, fundId: true },
  });
  const fundIds = versions.flatMap((v) => (v.fundId ? [v.fundId] : []));
  const funds = fundIds.length
    ? await prisma.fundVersion.findMany({
        where: { fundId: { in: fundIds }, knownTo: null, validTo: null },
        select: { fundId: true, name: true },
      })
    : [];
  const names = new Map(funds.map((f) => [f.fundId, f.name]));
  return new Map(
    versions.map((v) => [
      v.vehicleId,
      {
        id: v.vehicleId,
        name: v.name,
        fundId: v.fundId,
        fundName: v.fundId ? (names.get(v.fundId) ?? null) : null,
      },
    ]),
  );
}

function toRow(instrument: {
  id: string;
  versions: { name: string }[];
  identifiers: { kind: string; value: string; source: string }[];
  creditFacts: Prisma.CreditContractFactGetPayload<object>[];
  creditCorrections: Prisma.CreditFieldCorrectionGetPayload<object>[];
  creditExecutions: Prisma.CreditExecutionEventGetPayload<object>[];
  creditAnalysis: Prisma.CreditAnalysisEntryGetPayload<object>[];
  creditCollaterals: Prisma.CreditCollateralGetPayload<object>[];
  creditTransfers: Prisma.CreditCollateralTransferGetPayload<object>[];
}): CreditRow | null {
  const fact = instrument.creditFacts[0];
  if (!fact) return null;
  const collateral = instrument.creditCollaterals[0];
  return {
    instrumentId: instrument.id,
    name: instrument.versions[0]?.name ?? instrument.id,
    identifiers: instrument.identifiers,
    fact: {
      id: fact.id,
      dataBase: isoDay(fact.dataBase) as string,
      source: fact.source,
      vehicleId: fact.vehicleId,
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
      details: (fact.details ?? {}) as Record<string, unknown>,
      knownFrom: fact.knownFrom.toISOString(),
    },
    corrections: instrument.creditCorrections.map((c) => ({
      id: c.id,
      field: c.field,
      value: c.value as string | number,
      reason: c.reason,
      source: c.source,
      validFrom: isoDay(c.validFrom) as string,
      knownFrom: c.knownFrom.toISOString(),
    })),
    executions: instrument.creditExecutions.map((e) => ({
      id: e.id,
      stage: e.stage,
      date: isoDay(e.occurredOn),
      note: e.note,
      source: e.source,
      reversesId: e.reversesId,
      recordedAt: e.recordedAt.toISOString(),
    })),
    analysis: instrument.creditAnalysis.map((a) => ({
      id: a.id,
      kind: a.kind,
      key: a.key,
      value: a.value,
      cleared: a.cleared,
      reason: a.reason,
      source: a.source,
      validFrom: isoDay(a.validFrom) as string,
      knownFrom: a.knownFrom.toISOString(),
      recordedBy: a.recordedBy,
      approvedBy: a.approvedBy,
    })),
    collateral: collateral ? toCollateralRow(collateral) : null,
    transfers: instrument.creditTransfers.map((t) => ({
      id: t.id,
      date: isoDay(t.occurredOn) as string,
      amount: t.amount.toNumber(),
      note: t.note,
      reversesId: t.reversesId,
    })),
  };
}

export function toCollateralRow(c: Prisma.CreditCollateralGetPayload<object>): CollateralRow {
  return {
    id: c.id,
    hasRetention: c.hasRetention,
    initialRetained: c.initialRetained.toNumber(),
    targetLtv: dec(c.targetLtv),
    reviewMonths: c.reviewMonths,
    nextReview: isoDay(c.nextReview),
    forcedSaleValue: dec(c.forcedSaleValue),
    appraisalDate: isoDay(c.appraisalDate),
    state: c.state,
    location: c.location,
    typology: c.typology,
    areaM2: dec(c.areaM2),
    folderUrl: c.folderUrl,
    reason: c.reason,
    source: c.source,
    validFrom: isoDay(c.validFrom) as string,
    knownFrom: c.knownFrom.toISOString(),
    recordedBy: c.recordedBy,
  };
}

const rowInclude = (knownAt: Date) =>
  ({
    versions: {
      where: { ...knownWhere(knownAt), validTo: null },
      select: { name: true },
      take: 1,
    },
    identifiers: {
      where: knownWhere(knownAt),
      select: { kind: true, value: true, source: true },
    },
    // O fato mais recente por data-base, entre os que o sistema conhecia em `knownAt`.
    creditFacts: {
      where: knownWhere(knownAt),
      orderBy: { dataBase: 'desc' as const },
      take: 1,
    },
    creditCorrections: {
      where: knownWhere(knownAt),
      orderBy: { knownFrom: 'asc' as const },
    },
    creditExecutions: {
      where: { recordedAt: { lte: knownAt } },
      orderBy: { recordedAt: 'asc' as const },
    },
    creditAnalysis: {
      where: knownWhere(knownAt),
      orderBy: { knownFrom: 'asc' as const },
    },
    creditCollaterals: {
      where: knownWhere(knownAt),
      orderBy: { knownFrom: 'desc' as const },
      take: 1,
    },
    creditTransfers: {
      where: { recordedAt: { lte: knownAt } },
      orderBy: { occurredOn: 'asc' as const },
    },
  }) satisfies Prisma.InstrumentInclude;

/** Todas as CCIs que têm fato da servicer, como o sistema as conhecia em `knownAt`. */
export async function listCredits(knownAt: Date): Promise<CreditRow[]> {
  const instruments = await prisma.instrument.findMany({
    where: { creditFacts: { some: knownWhere(knownAt) } },
    include: rowInclude(knownAt),
  });
  return instruments.flatMap((instrument) => {
    const row = toRow(instrument);
    return row ? [row] : [];
  });
}

export async function creditById(id: string, knownAt: Date): Promise<CreditRow | null> {
  const instrument = await prisma.instrument.findUnique({
    where: { id },
    include: rowInclude(knownAt),
  });
  return instrument ? toRow(instrument) : null;
}

/** Os fatos que o sistema guardou de uma CCI, um por data-base e por conhecimento (o histórico). */
export async function factHistory(instrumentId: string) {
  const rows = await prisma.creditContractFact.findMany({
    where: { instrumentId },
    orderBy: [{ dataBase: 'desc' }, { knownFrom: 'desc' }],
    select: {
      id: true,
      dataBase: true,
      source: true,
      balance: true,
      daysPastDue: true,
      knownFrom: true,
      knownTo: true,
      batchId: true,
    },
  });
  return rows.map((row) => ({
    id: row.id,
    dataBase: isoDay(row.dataBase) as string,
    source: row.source,
    balance: row.balance.toNumber(),
    daysPastDue: row.daysPastDue,
    knownFrom: row.knownFrom.toISOString(),
    knownTo: row.knownTo ? row.knownTo.toISOString() : null,
    batchId: row.batchId,
  }));
}

/** Os fatos de todas as CCIs, com a correção do analista por cima, para a série mensal. */
export async function seriesFacts(knownAt: Date): Promise<SeriesFact[]> {
  const known = knownWhere(knownAt);
  const [facts, corrections, vehicleRows] = await Promise.all([
    prisma.creditContractFact.findMany({
      where: known,
      select: {
        instrumentId: true,
        vehicleId: true,
        dataBase: true,
        balance: true,
        daysPastDue: true,
        overdueAmount: true,
      },
    }),
    prisma.creditFieldCorrection.findMany({
      where: { ...known, field: { in: ['balance', 'daysPastDue', 'overdueAmount', 'vehicle'] } },
      select: { instrumentId: true, field: true, value: true, validFrom: true },
      orderBy: { knownFrom: 'asc' },
    }),
    prisma.creditVehicleVersion.findMany({
      where: { ...known, validTo: null },
      select: { vehicleId: true, name: true },
    }),
  ]);
  const vehicles = new Map(vehicleRows.map((v) => [v.vehicleId, v.name]));
  return facts.map((fact): SeriesFact => {
    const dataBase = isoDay(fact.dataBase) as string;
    const row: SeriesFact = {
      instrumentId: fact.instrumentId,
      vehicle: fact.vehicleId ? (vehicles.get(fact.vehicleId) ?? null) : null,
      dataBase,
      balance: fact.balance.toNumber(),
      daysPastDue: fact.daysPastDue,
      overdueAmount: dec(fact.overdueAmount),
    };
    // A correção vale da data-base em que foi fixada em diante.
    for (const c of corrections) {
      if (c.instrumentId !== fact.instrumentId || isoDay(c.validFrom)! > dataBase) continue;
      if (c.field === 'vehicle' && typeof c.value === 'string') row.vehicle = c.value;
      else if (c.field === 'balance' && typeof c.value === 'number') row.balance = c.value;
      else if (c.field === 'daysPastDue' && typeof c.value === 'number') row.daysPastDue = c.value;
      else if (c.field === 'overdueAmount' && typeof c.value === 'number')
        row.overdueAmount = c.value;
    }
    return row;
  });
}
