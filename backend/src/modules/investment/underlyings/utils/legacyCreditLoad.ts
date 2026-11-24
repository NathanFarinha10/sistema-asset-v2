import { foldLabel, isCetipCode } from '@shared/domain/identity';

import { CREDIT_EXECUTION_STAGE_KEYS, daysBetween } from './execution';

/**
 * A carga das CCIs do sistema anterior (pacote gestao-de-ccis, etapa 1). Função pura: planeja o
 * cadastro de cada CCI, o fato datado da servicer, as correções do analista, os marcos de execução
 * e os veículos. Nada se grava aqui.
 *
 * O que entra e o que não entra:
 * - **Entra:** o cadastro da CCI (instrumento `cci`, mesa de crédito), com o código da servicer
 *   como rótulo da fonte e o CETIP quando o código tem essa forma; o fato da servicer na data-base
 *   da CCI; as três correções que o analista fixou (`manual_keys`), agora com vigência; a etapa de
 *   execução; o veículo e o vínculo dele com o fundo; a análise que o analista fixou (DSCR, notas
 *   dos critérios, rating do comitê, elegibilidade, default e recuperação); o colateral retido, os
 *   repasses e os dados do imóvel; e o documento do mutuário que viajava no texto livre `obs`
 *   (dado pessoal: vai para o fato da CCI e só quem gerencia crédito o vê).
 * - **Não entra:** rating, provisão, LTV e indicadores (derivados: o motor recalcula, etapa 2);
 *   as séries de acompanhamento, que eram constantes no código.
 * - **O que não fecha vira pendência com dono** (regra de dado 7): código sem CETIP, CCI sem
 *   garantia, parcelas pagas acima do total, etapa de execução sem marco datado, veículo sem fundo,
 *   data-base defasada e todo campo preenchido que a carga ainda não leva (nada some em silêncio).
 */

export const CREDIT_LOAD_VERSION = '1.1.0';

/** Passou disto, a data-base está velha para um arquivo mensal da servicer (mês mais folga). */
export const STALE_DATA_BASE_DAYS = 45;

/** Os campos da servicer que o analista pode fixar com uma correção. */
export const CREDIT_CORRECTABLE_FIELDS = [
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
] as const;
export type CreditCorrectableField = (typeof CREDIT_CORRECTABLE_FIELDS)[number];

/** Como o `manual_keys` do sistema anterior chamava cada campo (banco e painel). */
const MANUAL_KEY_FIELDS: Record<string, CreditCorrectableField> = {
  saldo_devedor: 'balance',
  saldoDevedor: 'balance',
  valor_garantia: 'collateralValue',
  valorGarantia: 'collateralValue',
  valor_inadimplente: 'overdueAmount',
  valorInadimplente: 'overdueAmount',
  dias_atraso: 'daysPastDue',
  diasAtraso: 'daysPastDue',
  parcelas_pagas: 'paidInstallments',
  parcelasPagas: 'paidInstallments',
  parcelas_total: 'totalInstallments',
  parcelasTotal: 'totalInstallments',
  taxa: 'rate',
  indexador: 'indexer',
  duration: 'duration',
  vencimento: 'maturity',
  devedor: 'debtorName',
  veiculo: 'vehicle',
};

/* ------------------------------------------- entrada ------------------------------------------- */

/** Uma CCI como o export do sistema anterior a traz, já validada na borda (`legacyCreditReader`). */
export interface LegacyCci {
  /** O id da linha no sistema anterior (proveniência). */
  legacyId: string;
  /** O código da servicer (`CCI-HB-503192`) ou, em duas CCIs, o próprio CETIP. */
  code: string;
  debtor: string | null;
  vehicle: string | null;
  balance: number | null;
  collateralValue: number | null;
  overdueAmount: number | null;
  daysPastDue: number | null;
  paidInstallments: number | null;
  totalInstallments: number | null;
  rate: number | null;
  indexer: string | null;
  duration: number | null;
  /** `AAAA-MM-DD`. */
  maturity: string | null;
  /** Como veio: `mai/22`, `2015-03`. */
  issuedOn: string | null;
  issuedAmount: number | null;
  purpose: string | null;
  behavior: number[] | null;
  /** A etapa de execução (`status_manual`) e o texto do andamento (`status_detalhe`). */
  stage: string | null;
  stageNote: string | null;
  /** `ativa`, `arquivada` ou `prospeccao`. */
  situation: string | null;
  /** O código na instituição financeira (CETIP), a ponte com a carteira dos fundos. */
  ifCode: string | null;
  /** O `atualizado_em` da CCI: a data-base do saldo e do atraso. */
  dataBase: string | null;
  manualKeys: string[];
  /** O texto livre da servicer, de onde saem a referência, a emissão, a amortização e o documento. */
  notes: string | null;
  /** O que o analista decidiu no sistema anterior (a servicer não manda). */
  analysis: LegacyAnalysis;
  /** O colateral retido e os dados do imóvel; nulo quando nada foi preenchido. */
  collateral: LegacyCollateral | null;
  /** Os campos preenchidos que esta carga ainda não leva, por nome. */
  unsupported: Record<string, unknown>;
}

export interface LegacyAnalysis {
  dscr: number | null;
  /** O rating do comitê (`rating_manual`). */
  committeeRating: string | null;
  manualEligible: boolean | null;
  declaredDefault: boolean;
  inRecovery: boolean;
  /** Nota por critério qualitativo (`criterios`). */
  criteria: Record<string, { score: number; justification: string | null }>;
  /** `data_analise`: desde quando a análise vale (`AAAA-MM-DD`). */
  decidedOn: string | null;
}

export interface LegacyCollateral {
  hasRetention: boolean | null;
  /** O colateral retido que o sistema anterior gravou (`col_valor`), já com os repasses abatidos. */
  retained: number | null;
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
}

export interface LegacyTransfer {
  code: string;
  date: string;
  amount: number;
  note: string | null;
}

export interface LegacyVehicle {
  name: string;
  fundCnpj: string | null;
  notes: string | null;
}

export interface LegacyExecutionMarker {
  code: string;
  stage: string;
  /** `AAAA-MM-DD`. */
  date: string;
  note: string | null;
}

export interface LegacyCreditExport {
  /** A data em que o sistema anterior foi lido. */
  referenceDate: string;
  ccis: LegacyCci[];
  vehicles: LegacyVehicle[];
  markers: LegacyExecutionMarker[];
  /** Os repasses de colateral lançados (`repasses.json`, opcional). */
  transfers: LegacyTransfer[];
}

/** O instrumento que o cadastro já tem. */
export interface RegistryInstrument {
  id: string;
  name: string;
  category: string;
  identifiers: { kind: string; value: string; source: string }[];
}

/* -------------------------------------------- plano -------------------------------------------- */

export interface PlannedIdentifier {
  kind: 'cetip' | 'rotulo_fonte';
  value: string;
  source: 'sistema_anterior';
}

export interface PlannedFact {
  dataBase: string;
  /** O veículo, pelo nome (o plano de veículos diz o fundo). */
  vehicle: string | null;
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
  /** `AAAA-MM`. */
  issuedMonth: string | null;
  issuedAmount: number | null;
  purpose: string | null;
  behavior: number[] | null;
  /** `PRICE`, `SAC`… lido do texto livre. */
  amortization: string | null;
  details: {
    servicerRef?: string;
    issuanceId?: string;
    assignor?: string;
    /** O documento do mutuário (CPF/CNPJ, às vezes já mascarado): dado pessoal, vê quem gerencia crédito. */
    debtorDocument?: string;
    /** Os campos que o arquivo da servicer trouxe em branco e herdaram o valor do fato anterior. */
    carriedFields?: string[];
  };
}

export interface PlannedCorrection {
  field: CreditCorrectableField;
  value: string | number;
  reason: string;
}

export interface PlannedExecution {
  stage: string;
  /** Nulo quando o sistema anterior não guardou o marco. */
  date: string | null;
  note: string | null;
}

export interface PlannedContract {
  code: string;
  name: string;
  legacyId: string;
  /** O cadastro que já existe para esta CCI; nulo se vai ser criado. */
  instrumentId: string | null;
  /** Todos os identificadores que a CCI deve ter. */
  identifiers: PlannedIdentifier[];
  /** Os que o cadastro ainda não tem. */
  identifiersToAdd: PlannedIdentifier[];
  fact: PlannedFact;
  corrections: PlannedCorrection[];
  executions: PlannedExecution[];
  analysis: PlannedAnalysis[];
  collateral: PlannedCollateral | null;
  transfers: PlannedTransfer[];
}

/** Uma decisão de análise fixada no sistema anterior, como entra em `credit_analysis_entries`. */
export interface PlannedAnalysis {
  kind: string;
  key: string;
  value: unknown;
  /** Desde quando vale (`AAAA-MM-DD`). */
  validFrom: string;
  reason: string;
}

export interface PlannedCollateral {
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
}

export interface PlannedTransfer {
  date: string;
  amount: number;
  note: string | null;
}

export interface PlannedVehicle {
  name: string;
  /** O CNPJ do fundo da casa; nulo quando o veículo não é fundo ou ainda não foi ligado. */
  fundCnpj: string | null;
  notes: string | null;
  contracts: number;
}

export interface CreditFinding {
  code: string;
  contractCode: string | null;
  message: string;
}

export interface CreditLoadPlan {
  version: string;
  referenceDate: string;
  contracts: PlannedContract[];
  vehicles: PlannedVehicle[];
  findings: CreditFinding[];
  counts: {
    contracts: number;
    toCreate: number;
    alreadyInRegistry: number;
    vehicles: number;
    vehiclesWithFund: number;
    corrections: number;
    executions: number;
    executionsWithoutDate: number;
    analysis: number;
    collaterals: number;
    transfers: number;
    /** Soma do saldo devedor, em reais com centavos. */
    totalBalance: number;
    skipped: number;
    ignoredProtectedKeys: number;
  };
}

/* -------------------------------------------- regras -------------------------------------------- */

const MONTHS: Record<string, string> = {
  jan: '01',
  fev: '02',
  mar: '03',
  abr: '04',
  mai: '05',
  jun: '06',
  jul: '07',
  ago: '08',
  set: '09',
  out: '10',
  nov: '11',
  dez: '12',
};

/**
 * O mês de emissão como `AAAA-MM`. O painel dava `mai/22`, `dez/23` ou `2015-03`; `03/2015` também
 * vale. Nulo quando não se lê (o chamador avisa): nunca um mês chutado.
 */
export function issuedMonthOf(raw: string | null | undefined): string | null {
  const text = (raw ?? '').trim().toLowerCase();
  if (!text) return null;
  const iso = /^(\d{4})-(\d{2})(?:-\d{2})?$/.exec(text);
  if (iso) return Number(iso[2]) >= 1 && Number(iso[2]) <= 12 ? `${iso[1]}-${iso[2]}` : null;
  const named = /^([a-zç]{3})[/.-](\d{2}|\d{4})$/.exec(text);
  if (named && MONTHS[named[1]]) {
    const year = named[2].length === 2 ? `20${named[2]}` : named[2];
    return `${year}-${MONTHS[named[1]]}`;
  }
  const numeric = /^(\d{2})\/(\d{4})$/.exec(text);
  if (numeric && Number(numeric[1]) >= 1 && Number(numeric[1]) <= 12) {
    return `${numeric[2]}-${numeric[1]}`;
  }
  return null;
}

/**
 * Lê do texto livre da servicer o que é dado estruturado (referência, id da emissão, amortização,
 * cedente e o documento do mutuário, `CPF/CNPJ …`, que é dado pessoal e só quem gerencia crédito vê).
 */
export function parseServicerNotes(notes: string | null | undefined): {
  servicerRef?: string;
  issuanceId?: string;
  amortization?: string;
  assignor?: string;
  debtorDocument?: string;
} {
  const result: ReturnType<typeof parseServicerNotes> = {};
  const parts = (notes ?? '')
    .split('·')
    .map((part) => part.trim())
    .filter(Boolean);
  for (const part of parts) {
    const ref = /^Servicer ref\.\s*(.+)$/i.exec(part);
    const issuance = /^emissor\s+(\S+)$/i.exec(part);
    const amortization = /^amort\.\s*(\S+)$/i.exec(part);
    const document = /^CPF\/CNPJ\s+(\S+)$/i.exec(part);
    if (ref) result.servicerRef = ref[1];
    else if (issuance) result.issuanceId = issuance[1];
    else if (amortization) result.amortization = amortization[1].toUpperCase();
    else if (document) result.debtorDocument = document[1];
    else if (!/^CPF\/CNPJ\b/i.test(part) && !result.assignor) result.assignor = part;
  }
  return result;
}

const money = (value: number | null) => (value === null ? null : Math.round(value * 100) / 100);

/** O nome do cadastro: o código da servicer já começa por "CCI"; o CETIP ganha o prefixo. */
const instrumentName = (code: string) => (/^CCI\b/i.test(code) ? code : `CCI ${code}`);

/**
 * Os identificadores da CCI: o rótulo da servicer (sempre; a fonte é sistema_anterior porque foi
 * assim que ele chegou, e o leitor do arquivo mensal acrescenta a fonte servicer) e o CETIP, quando o código dela ou o
 * `codigo_if` tem essa forma. O código interno da servicer (`CCI-HB-503192`) não é o CETIP da
 * carteira, e por isso nenhuma das 28 casa com a carteira dos fundos até o CETIP ser carregado.
 */
const identifiersOf = (code: string, ifCode: string | null): PlannedIdentifier[] => {
  const list: PlannedIdentifier[] = [];
  const cetips = [code, ifCode ?? ''].map((value) => value.trim().toUpperCase());
  for (const value of new Set(cetips.filter((v) => isCetipCode(v)))) {
    list.push({ kind: 'cetip', value, source: 'sistema_anterior' });
  }
  list.push({ kind: 'rotulo_fonte', value: code.trim(), source: 'sistema_anterior' });
  return list;
};

const has = (instrument: RegistryInstrument, identifier: PlannedIdentifier) =>
  instrument.identifiers.some(
    (known) =>
      known.kind === identifier.kind &&
      known.value.toUpperCase() === identifier.value.toUpperCase() &&
      known.source === identifier.source,
  );

/** A CCI que o cadastro já tem: pelo CETIP (da carteira) ou pelo rótulo da servicer. */
function findInRegistry(
  identifiers: readonly PlannedIdentifier[],
  registry: readonly RegistryInstrument[],
): RegistryInstrument | null {
  const candidates = registry.filter((instrument) => instrument.category === 'cci');
  for (const identifier of identifiers) {
    const found = candidates.find((instrument) => has(instrument, identifier));
    if (found) return found;
  }
  return null;
}

/** As correções que o analista fixou: o valor fixado é o que está no fato. */
function correctionsOf(cci: LegacyCci, fact: PlannedFact) {
  const corrections: PlannedCorrection[] = [];
  const fields = new Set<CreditCorrectableField>();
  let ignored = 0;
  for (const key of cci.manualKeys) {
    const field = MANUAL_KEY_FIELDS[key];
    if (!field) {
      ignored += 1;
      continue;
    }
    fields.add(field);
  }
  const valueOf = (field: CreditCorrectableField): string | number | null =>
    field === 'vehicle' ? fact.vehicle : (fact[field] as string | number | null);
  for (const field of CREDIT_CORRECTABLE_FIELDS) {
    if (!fields.has(field)) continue;
    const value = valueOf(field);
    if (value === null) continue;
    corrections.push({
      field,
      value,
      reason:
        'Fixado pelo analista no sistema anterior (manual_keys); o autor, a data e o valor da servicer não foram guardados.',
    });
  }
  return { corrections, ignored };
}

const LEGACY_ANALYSIS_REASON =
  'Fixado pelo analista no sistema anterior; o autor e o motivo não foram guardados.';

/**
 * As decisões de análise do sistema anterior. Só entra o que foi preenchido: DSCR e nota vazios não
 * viram zero (regra de dado 3), `false` de default e recuperação é o padrão e não é decisão, e
 * `elegivel_manual` nulo é "sem decisão" (diferente de `false`, que é uma decisão).
 */
export function plannedAnalysis(analysis: LegacyAnalysis, dataBase: string): PlannedAnalysis[] {
  const validFrom = analysis.decidedOn ?? dataBase;
  const entry = (kind: string, value: unknown, key = ''): PlannedAnalysis => ({
    kind,
    key,
    value,
    validFrom,
    reason: LEGACY_ANALYSIS_REASON,
  });
  const list: PlannedAnalysis[] = [];
  if (analysis.dscr !== null) list.push(entry('dscr', analysis.dscr));
  for (const [id, criterion] of Object.entries(analysis.criteria).sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    list.push(
      entry(
        'qualitative',
        {
          score: criterion.score,
          ...(criterion.justification ? { justification: criterion.justification } : {}),
        },
        id,
      ),
    );
  }
  if (analysis.committeeRating) list.push(entry('committee_rating', analysis.committeeRating));
  if (analysis.manualEligible !== null)
    list.push(entry('manual_eligibility', analysis.manualEligible));
  if (analysis.declaredDefault) list.push(entry('declared_default', true));
  if (analysis.inRecovery) list.push(entry('in_recovery', true));
  return list;
}

/**
 * O colateral e o imóvel do sistema anterior. O `col_valor` de lá é o que sobrou DEPOIS dos
 * repasses, e aqui o retido nunca é gravado (é o inicial menos o extrato): o inicial é o que sobrou
 * mais os repasses lançados.
 */
export function plannedCollateral(
  collateral: LegacyCollateral | null,
  transfers: readonly { amount: number }[],
): PlannedCollateral | null {
  if (!collateral && transfers.length === 0) return null;
  const transferred = transfers.reduce((sum, t) => sum + t.amount, 0);
  const c = collateral;
  return {
    hasRetention: c?.hasRetention ?? null,
    initialRetained: money((c?.retained ?? 0) + transferred) as number,
    targetLtv: c?.targetLtv ?? null,
    reviewMonths: c?.reviewMonths ?? null,
    nextReview: c?.nextReview ?? null,
    forcedSaleValue: c?.forcedSaleValue ?? null,
    appraisalDate: c?.appraisalDate ?? null,
    state: c?.state ?? null,
    location: c?.location ?? null,
    typology: c?.typology ?? null,
    areaM2: c?.areaM2 ?? null,
    folderUrl: c?.folderUrl ?? null,
  };
}

/* --------------------------------------------- plano --------------------------------------------- */

export function planCreditLoad(
  input: LegacyCreditExport,
  registry: readonly RegistryInstrument[],
): CreditLoadPlan {
  const findings: CreditFinding[] = [];
  const contracts: PlannedContract[] = [];
  let skipped = 0;
  let ignoredProtectedKeys = 0;
  const staleBases: string[] = [];

  const markersOf = (code: string) =>
    input.markers
      .filter((marker) => marker.code === code)
      .map((marker) => ({ stage: marker.stage, date: marker.date, note: marker.note }));

  for (const cci of input.ccis) {
    const skip = (code: string, message: string) => {
      findings.push({ code, contractCode: cci.code, message });
      skipped += 1;
    };
    if ((cci.situation ?? 'ativa') !== 'ativa') {
      skip(
        'situacao_nao_carregada',
        `${cci.code} está "${cci.situation}": só a carteira ativa entra nesta carga.`,
      );
      continue;
    }
    if (cci.balance === null) {
      skip('saldo_ausente', `${cci.code} não tem saldo devedor: a CCI não entra.`);
      continue;
    }
    if (!cci.dataBase) {
      skip('sem_data_base', `${cci.code} não tem data-base: o saldo não tem a que se referir.`);
      continue;
    }

    const notes = parseServicerNotes(cci.notes);
    const issuedMonth = issuedMonthOf(cci.issuedOn);
    if (cci.issuedOn && !issuedMonth) {
      findings.push({
        code: 'emissao_ilegivel',
        contractCode: cci.code,
        message: `${cci.code}: a emissão "${cci.issuedOn}" não se lê como mês; ficou em branco.`,
      });
    }

    const fact: PlannedFact = {
      dataBase: cci.dataBase,
      vehicle: cci.vehicle?.trim() || null,
      debtorName: cci.debtor?.trim() || null,
      balance: money(cci.balance) as number,
      collateralValue: money(cci.collateralValue),
      overdueAmount: money(cci.overdueAmount),
      daysPastDue: cci.daysPastDue,
      paidInstallments: cci.paidInstallments,
      totalInstallments: cci.totalInstallments,
      rate: cci.rate,
      indexer: cci.indexer?.trim() || null,
      duration: cci.duration,
      maturity: cci.maturity,
      issuedMonth,
      issuedAmount: money(cci.issuedAmount),
      purpose: cci.purpose?.trim() || null,
      behavior: cci.behavior,
      amortization: notes.amortization ?? null,
      details: {
        ...(notes.servicerRef ? { servicerRef: notes.servicerRef } : {}),
        ...(notes.issuanceId ? { issuanceId: notes.issuanceId } : {}),
        ...(notes.assignor ? { assignor: notes.assignor } : {}),
        ...(notes.debtorDocument ? { debtorDocument: notes.debtorDocument } : {}),
      },
    };

    const identifiers = identifiersOf(cci.code, cci.ifCode);
    const known = findInRegistry(identifiers, registry);
    const { corrections, ignored } = correctionsOf(cci, fact);
    ignoredProtectedKeys += ignored;

    // A execução: a etapa vem do campo `status_manual`; os marcos datados, do histórico (vazio).
    const executions: PlannedExecution[] = [];
    if (cci.stage) {
      if (!CREDIT_EXECUTION_STAGE_KEYS.includes(cci.stage)) {
        findings.push({
          code: 'etapa_desconhecida',
          contractCode: cci.code,
          message: `${cci.code}: "${cci.stage}" não é uma etapa da execução; não entrou.`,
        });
      } else {
        const dated = markersOf(cci.code);
        if (dated.length > 0) {
          executions.push(...dated);
        } else {
          executions.push({ stage: cci.stage, date: null, note: cci.stageNote });
          findings.push({
            code: 'etapa_sem_marco',
            contractCode: cci.code,
            message: `${cci.code} está em "${cci.stage}" sem nenhum marco datado: os dias na etapa são desconhecidos.`,
          });
        }
      }
    }

    if (!identifiers.some((identifier) => identifier.kind === 'cetip')) {
      findings.push({
        code: 'sem_codigo_if',
        contractCode: cci.code,
        message: `${cci.code} não tem o código CETIP: não casa com a carteira dos fundos.`,
      });
    }
    if (cci.collateralValue === null) {
      findings.push({
        code: 'sem_garantia',
        contractCode: cci.code,
        message: `${cci.code} não tem valor de garantia: o LTV não se calcula.`,
      });
    }
    if (
      cci.paidInstallments !== null &&
      cci.totalInstallments !== null &&
      cci.paidInstallments > cci.totalInstallments
    ) {
      findings.push({
        code: 'parcelas_pagas_maior_que_total',
        contractCode: cci.code,
        message: `${cci.code} tem ${cci.paidInstallments} parcelas pagas de ${cci.totalInstallments}.`,
      });
    }
    const unsupported = Object.keys(cci.unsupported);
    if (unsupported.length > 0) {
      findings.push({
        code: 'campo_nao_carregado',
        contractCode: cci.code,
        message: `${cci.code} tem campos preenchidos que a carga ainda não leva: ${unsupported.join(', ')}.`,
      });
    }
    const age = daysBetween(cci.dataBase, input.referenceDate);
    if (age !== null && age > STALE_DATA_BASE_DAYS) staleBases.push(cci.dataBase);

    const transfers = input.transfers
      .filter((transfer) => transfer.code === cci.code)
      .map((transfer) => ({ date: transfer.date, amount: transfer.amount, note: transfer.note }));
    const collateral = plannedCollateral(cci.collateral, transfers);
    if (transfers.length > 0 && !cci.collateral) {
      findings.push({
        code: 'repasses_sem_colateral',
        contractCode: cci.code,
        message: `${cci.code} tem ${transfers.length} repasses e nenhum colateral retido gravado: o inicial foi tomado como a soma dos repasses.`,
      });
    }

    contracts.push({
      code: cci.code,
      name: instrumentName(cci.code),
      legacyId: cci.legacyId,
      instrumentId: known?.id ?? null,
      identifiers,
      identifiersToAdd: known ? identifiers.filter((id) => !has(known, id)) : identifiers,
      fact,
      corrections,
      executions,
      analysis: plannedAnalysis(cci.analysis, cci.dataBase),
      collateral,
      transfers,
    });
  }

  if (staleBases.length > 0) {
    findings.push({
      code: 'data_base_defasada',
      contractCode: null,
      message: `${staleBases.length} CCIs com data-base mais de ${STALE_DATA_BASE_DAYS} dias antes da referência (${input.referenceDate}); a mais antiga é ${[...staleBases].sort()[0]}.`,
    });
  }

  // Os veículos: os do cadastro do sistema anterior e os que só aparecem no nome da CCI.
  const vehicles = new Map<string, PlannedVehicle>();
  const key = (name: string) => foldLabel(name);
  for (const vehicle of input.vehicles) {
    vehicles.set(key(vehicle.name), {
      name: vehicle.name,
      fundCnpj: vehicle.fundCnpj,
      notes: vehicle.notes,
      contracts: 0,
    });
  }
  for (const contract of contracts) {
    const name = contract.fact.vehicle;
    if (!name) continue;
    const found = vehicles.get(key(name));
    if (found) found.contracts += 1;
    else {
      vehicles.set(key(name), { name, fundCnpj: null, notes: null, contracts: 1 });
      findings.push({
        code: 'veiculo_nao_cadastrado',
        contractCode: contract.code,
        message: `${contract.code}: o veículo "${name}" não está no cadastro de veículos; criado sem fundo.`,
      });
    }
  }
  for (const vehicle of vehicles.values()) {
    if (vehicle.contracts > 0 && !vehicle.fundCnpj) {
      findings.push({
        code: 'veiculo_sem_fundo',
        contractCode: null,
        message: `O veículo "${vehicle.name}" (${vehicle.contracts} CCIs) não está ligado a um fundo da plataforma.`,
      });
    }
  }

  const planned = [...vehicles.values()].filter((vehicle) => vehicle.contracts > 0);
  return {
    version: CREDIT_LOAD_VERSION,
    referenceDate: input.referenceDate,
    contracts,
    vehicles: planned,
    findings,
    counts: {
      contracts: contracts.length,
      toCreate: contracts.filter((c) => c.instrumentId === null).length,
      alreadyInRegistry: contracts.filter((c) => c.instrumentId !== null).length,
      vehicles: planned.length,
      vehiclesWithFund: planned.filter((vehicle) => vehicle.fundCnpj).length,
      corrections: contracts.reduce((sum, c) => sum + c.corrections.length, 0),
      executions: contracts.reduce((sum, c) => sum + c.executions.length, 0),
      executionsWithoutDate: contracts.reduce(
        (sum, c) => sum + c.executions.filter((e) => e.date === null).length,
        0,
      ),
      analysis: contracts.reduce((sum, c) => sum + c.analysis.length, 0),
      collaterals: contracts.filter((c) => c.collateral !== null).length,
      transfers: contracts.reduce((sum, c) => sum + c.transfers.length, 0),
      totalBalance: money(contracts.reduce((sum, c) => sum + c.fact.balance, 0)) as number,
      skipped,
      ignoredProtectedKeys,
    },
  };
}
