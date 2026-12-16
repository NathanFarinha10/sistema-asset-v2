import { foldAnalysis, type AnalysisEntry } from './creditAnalysis';
import {
  describeCollateral,
  forcedSaleDiscount,
  forcedSaleLtv,
  type CollateralTerms,
  type CollateralView,
  type Transfer,
} from './creditCollateral';
import { applyCorrections, type CreditFactFields } from './effectiveFact';
import {
  currentStage,
  executionFlow,
  executionStatus,
  type ExecutionMarker,
  type ExecutionStatus,
  type ExecutionStep,
} from './execution';
import type { CreditExposure } from './creditTypes';
import type { CreditCorrectableField } from './legacyCreditLoad';

/**
 * A CCI como a tela a lê: o fato da servicer com as correções do analista por cima, o veículo, os
 * códigos e a situação da execução 9.514. Função pura sobre o que o repositório devolve: a tela
 * lê resultado e nunca refaz conta (ADR 0008). Rating, provisão e LTV não estão aqui: nascem do
 * motor. O colateral (necessário, excedente, LTV do imóvel e do laudo) é controle do analista, não
 * métrica do motor, e vem de `creditCollateral`.
 */

export interface CreditSource {
  instrumentId: string;
  name: string;
  identifiers: { kind: string; value: string; source: string }[];
  /** O veículo não é campo do fato: vem de `vehicleId` e do cadastro de veículos. */
  fact: Omit<CreditFactFields, 'vehicle'> & {
    id: string;
    dataBase: string;
    source: string;
    vehicleId: string | null;
    issuedMonth: string | null;
    issuedAmount: number | null;
    purpose: string | null;
    behavior: number[] | null;
    amortization: string | null;
    details: Record<string, unknown>;
  };
  corrections: { field: string; value: string | number }[];
  executions: {
    id: string;
    stage: string;
    date: string | null;
    note: string | null;
    reversesId: string | null;
  }[];
  /** As decisões de análise vigentes. */
  analysis: AnalysisEntry[];
  /** Os parâmetros do colateral e os dados do imóvel que a servicer não manda. */
  collateral: (CollateralTerms & PropertyData) | null;
  transfers: Transfer[];
}

/** Os dados do imóvel que vêm do laudo e da pasta do ativo, não da servicer. */
export interface PropertyData {
  forcedSaleValue: number | null;
  appraisalDate: string | null;
  state: string | null;
  location: string | null;
  typology: string | null;
  areaM2: number | null;
  folderUrl: string | null;
}

export interface VehicleSource {
  id: string;
  name: string;
  fundId: string | null;
  fundName: string | null;
}

export interface CreditSummary {
  id: string;
  name: string;
  codes: { cetip: string | null; servicer: string | null };
  vehicle: VehicleSource | null;
  dataBase: string;
  /** De onde veio o fato: `sistema_anterior` (carga) ou `servicer` (arquivo mensal). */
  source: string;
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
  amortization: string | null;
  correctedFields: CreditCorrectableField[];
  execution: ExecutionStatus;
}

const CORRECTABLE = new Set<string>([
  'balance',
  'collateralValue',
  'overdueAmount',
  'daysPastDue',
  'paidInstallments',
  'totalInstallments',
  'rate',
  'indexer',
  'duration',
  'maturity',
  'debtorName',
  'vehicle',
]);

const markersOf = (source: CreditSource): ExecutionMarker[] =>
  source.executions.map((e) => ({
    id: e.id,
    stage: e.stage,
    date: e.date,
    note: e.note,
    reversesId: e.reversesId,
  }));

/** O fato com as correções por cima; o veículo corrigido é o nome, e o cadastro o resolve. */
function effective(source: CreditSource, vehicles: ReadonlyMap<string, VehicleSource>) {
  const known = source.corrections.filter((c) => CORRECTABLE.has(c.field)) as {
    field: CreditCorrectableField;
    value: string | number;
  }[];
  const vehicleOfFact = source.fact.vehicleId
    ? (vehicles.get(source.fact.vehicleId) ?? null)
    : null;
  const { values, correctedFields } = applyCorrections(
    { ...source.fact, vehicle: vehicleOfFact?.name ?? null },
    known,
  );
  const vehicle =
    correctedFields.includes('vehicle') && values.vehicle
      ? ([...vehicles.values()].find(
          (v) => v.name.toLowerCase() === String(values.vehicle).toLowerCase(),
        ) ?? { id: '', name: String(values.vehicle), fundId: null, fundName: null })
      : vehicleOfFact;
  return { values, correctedFields, vehicle };
}

/**
 * O fundo a que a CCI pertence: o do veículo que vale (o do fato, ou o que o analista corrigiu).
 * Nulo quando a CCI não tem veículo, ou o veículo não tem fundo: o escopo por gestora a trata como
 * "sem gestora conhecida".
 */
export function fundIdOfCredit(
  source: CreditSource,
  vehicles: ReadonlyMap<string, VehicleSource>,
): string | null {
  return effective(source, vehicles).vehicle?.fundId ?? null;
}

/**
 * A exposição que os motores leem: o valor que vale (a servicer com a correção do analista por
 * cima), as decisões de análise vigentes (DSCR, notas qualitativas, rating do comitê, elegibilidade
 * manual, default declarado, recuperação) e o colateral retido (inicial menos repasses). Sem
 * decisão e sem colateral a exposição é a mesma de antes, e as execuções gravadas continuam
 * valendo pelo hash.
 */
export function exposureOf(
  source: CreditSource,
  vehicles: ReadonlyMap<string, VehicleSource>,
): CreditExposure {
  const { values, vehicle } = effective(source, vehicles);
  const label = source.identifiers.find((i) => i.kind === 'rotulo_fonte')?.value;
  const cetip = source.identifiers.find((i) => i.kind === 'cetip')?.value;
  const analysis = foldAnalysis(source.analysis);
  const collateral = describeCollateral(source.collateral, source.transfers, {
    balance: values.balance,
    collateralValue: values.collateralValue,
  });
  return {
    id: source.instrumentId,
    code: label ?? cetip ?? source.name,
    debtor: values.debtorName,
    vehicle: vehicle?.name ?? null,
    balance: values.balance,
    collateralValue: values.collateralValue,
    retainedCollateral: collateral.retained > 0 ? collateral.retained : null,
    overdueAmount: values.overdueAmount,
    daysPastDue: values.daysPastDue,
    rate: values.rate,
    duration: values.duration,
    indexer: values.indexer,
    dataBase: source.fact.dataBase,
    dscr: analysis.dscr,
    qualitative: analysis.qualitative,
    declaredDefault: analysis.declaredDefault,
    inRecovery: analysis.inRecovery,
    manualRating: analysis.manualRating,
    manualEligible: analysis.manualEligible,
  };
}

export function summarizeCredit(
  source: CreditSource,
  vehicles: ReadonlyMap<string, VehicleSource>,
  today: string,
): CreditSummary {
  const { values, correctedFields, vehicle } = effective(source, vehicles);
  const markers = markersOf(source);
  const stage = currentStage(markers);
  const label = source.identifiers.find((i) => i.kind === 'rotulo_fonte')?.value ?? null;
  return {
    id: source.instrumentId,
    name: source.name,
    codes: {
      cetip: source.identifiers.find((i) => i.kind === 'cetip')?.value ?? null,
      servicer: label,
    },
    vehicle,
    dataBase: source.fact.dataBase,
    source: source.fact.source,
    debtorName: values.debtorName,
    balance: values.balance,
    collateralValue: values.collateralValue,
    overdueAmount: values.overdueAmount,
    daysPastDue: values.daysPastDue,
    paidInstallments: values.paidInstallments,
    totalInstallments: values.totalInstallments,
    rate: values.rate,
    indexer: values.indexer,
    duration: values.duration,
    maturity: values.maturity,
    issuedMonth: source.fact.issuedMonth,
    amortization: source.fact.amortization,
    correctedFields,
    execution: executionStatus(stage, markers, today),
  };
}

export interface CreditDetail extends CreditSummary {
  /** Como cada fonte chama a CCI (código da servicer, CETIP), com a fonte. */
  identifiers: { kind: string; value: string; source: string }[];
  issuedAmount: number | null;
  purpose: string | null;
  behavior: number[] | null;
  details: Record<string, unknown>;
  flow: ExecutionStep[];
  markers: { id: string; stage: string; date: string | null; note: string | null }[];
  /** O colateral e o imóvel como o controle do analista os conta (não é métrica do motor). */
  collateral: CollateralView & {
    property: PropertyData;
    forcedSaleLtv: number | null;
    forcedSaleDiscount: number | null;
  };
  /** As decisões de análise que valem hoje. */
  decisions: AnalysisEntry[];
}

export function detailOfCredit(
  source: CreditSource,
  vehicles: ReadonlyMap<string, VehicleSource>,
  today: string,
): CreditDetail {
  const markers = markersOf(source);
  const summary = summarizeCredit(source, vehicles, today);
  const property: PropertyData = {
    forcedSaleValue: source.collateral?.forcedSaleValue ?? null,
    appraisalDate: source.collateral?.appraisalDate ?? null,
    state: source.collateral?.state ?? null,
    location: source.collateral?.location ?? null,
    typology: source.collateral?.typology ?? null,
    areaM2: source.collateral?.areaM2 ?? null,
    folderUrl: source.collateral?.folderUrl ?? null,
  };
  return {
    ...summary,
    collateral: {
      ...describeCollateral(source.collateral, source.transfers, {
        balance: summary.balance,
        collateralValue: summary.collateralValue,
      }),
      property,
      forcedSaleLtv: forcedSaleLtv(summary.balance, property.forcedSaleValue),
      forcedSaleDiscount: forcedSaleDiscount(summary.collateralValue, property.forcedSaleValue),
    },
    decisions: source.analysis,
    identifiers: source.identifiers,
    issuedAmount: source.fact.issuedAmount,
    purpose: source.fact.purpose,
    behavior: source.fact.behavior,
    details: source.fact.details,
    flow: executionFlow(markers, today),
    markers: source.executions
      .filter((e) => !e.reversesId)
      .map((e) => ({ id: e.id, stage: e.stage, date: e.date, note: e.note })),
  };
}

export interface CreditTotals {
  count: number;
  balance: number;
  withCollateral: number;
  collateralValue: number;
  withOverdue: number;
  overdueAmount: number;
  inExecution: number;
}

const cents = (value: number) => Math.round(value * 100) / 100;

/** Os totais da lista: contagem e soma, sem derivar métrica (LTV e provisão vêm do motor). */
export function totalsOf(items: readonly CreditSummary[]): CreditTotals {
  const withCollateral = items.filter((i) => i.collateralValue !== null);
  const overdue = items.filter((i) => (i.overdueAmount ?? 0) > 0);
  return {
    count: items.length,
    balance: cents(items.reduce((sum, i) => sum + i.balance, 0)),
    withCollateral: withCollateral.length,
    collateralValue: cents(withCollateral.reduce((sum, i) => sum + (i.collateralValue ?? 0), 0)),
    withOverdue: overdue.length,
    overdueAmount: cents(overdue.reduce((sum, i) => sum + (i.overdueAmount ?? 0), 0)),
    inExecution: items.filter((i) => i.execution.stage !== null).length,
  };
}
