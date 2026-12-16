import type { FieldSource } from './fundEdit';

/**
 * A ficha completa do fundo e da subclasse (pacote pagina-fundo, regra 4 e decisão 4, de
 * 17/11/2026). No sistema anterior eram campos de texto livre, nunca preenchidos; aqui são
 * listas fechadas e uma taxa de performance com régua, periodicidade e método. Puro.
 */

export const ANBIMA_CLASSES = [
  'renda_fixa',
  'acoes',
  'multimercado',
  'cambial',
  'fii',
  'fidc',
  'fiagro',
  'fip',
  'etf',
  'previdencia',
] as const;
export const TARGET_AUDIENCES = ['geral', 'qualificado', 'profissional'] as const;
export const TAXATION_REGIMES = [
  'longo_prazo',
  'curto_prazo',
  'acoes',
  'imobiliario',
  'participacoes',
  'isento_ou_outro',
] as const;
export const HURDLE_KINDS = ['indice', 'percentual', 'spread'] as const;
export const PERFORMANCE_PERIODS = ['mensal', 'trimestral', 'semestral', 'anual'] as const;
export const PERFORMANCE_METHODS = ['ativo', 'passivo', 'ajuste'] as const;

export interface Performance {
  /** % sobre o que exceder a régua. */
  fee: number | null;
  hurdleKind: string | null;
  /** O código da série de mercado (`CDI`, `IPCA`). */
  hurdleIndex: string | null;
  /** `percentual`: quanto do índice (100 = 100%); `spread`: % ao ano. */
  hurdleValue: number | null;
  period: string | null;
  method: string | null;
  highWaterMark: boolean | null;
}

export const NO_PERFORMANCE: Performance = {
  fee: null,
  hurdleKind: null,
  hurdleIndex: null,
  hurdleValue: null,
  period: null,
  method: null,
  highWaterMark: null,
};

/** O que só o fundo tem na ficha, além dos campos antigos. */
export interface FundSheet {
  performance: Performance;
  maxAdministrationFee: number | null;
  exitFee: number | null;
  anbimaClass: string | null;
  targetAudience: string | null;
  taxation: string | null;
  ratingAgency: { cnpj: string | null; name: string | null };
  minInitialInvestment: number | null;
  minMovement: number | null;
  minBalance: number | null;
  /** AAAA-MM-DD. */
  inceptionDate: string | null;
  notes: string | null;
}

export const emptyFundSheet = (): FundSheet => ({
  performance: { ...NO_PERFORMANCE },
  maxAdministrationFee: null,
  exitFee: null,
  anbimaClass: null,
  targetAudience: null,
  taxation: null,
  ratingAgency: { cnpj: null, name: null },
  minInitialInvestment: null,
  minMovement: null,
  minBalance: null,
  inceptionDate: null,
  notes: null,
});

export interface Terms {
  applicationQuotaDays: number | null;
  applicationSettlementDays: number | null;
  redemptionQuotaDays: number | null;
  redemptionSettlementDays: number | null;
  termsDayCount: string | null;
}

/** A ficha da subclasse: tudo nulo = vale o do fundo (regra 4). */
export interface ClassSheet {
  performance: Performance;
  maxAdministrationFee: number | null;
  exitFee: number | null;
  targetAudience: string | null;
  taxation: string | null;
  terms: Terms;
  notes: string | null;
}

export const NO_TERMS: Terms = {
  applicationQuotaDays: null,
  applicationSettlementDays: null,
  redemptionQuotaDays: null,
  redemptionSettlementDays: null,
  termsDayCount: null,
};

export const emptyClassSheet = (): ClassSheet => ({
  performance: { ...NO_PERFORMANCE },
  maxAdministrationFee: null,
  exitFee: null,
  targetAudience: null,
  taxation: null,
  terms: { ...NO_TERMS },
  notes: null,
});

/* ------------------------------------ edição ------------------------------------ */

/** Os grupos da ficha que ganham fonte própria em `field_sources`. */
export const FUND_SHEET_GROUPS = [
  'performance',
  'extraFees',
  'anbimaClass',
  'targetAudience',
  'taxation',
  'ratingAgency',
  'minimums',
  'inceptionDate',
  'notes',
] as const;
export const CLASS_SHEET_GROUPS = [
  'performance',
  'extraFees',
  'targetAudience',
  'taxation',
  'terms',
  'notes',
] as const;

export type SheetCheck = { ok: true } | { ok: false; code: string; message: string };

const refuse = (code: string, message: string): SheetCheck => ({ ok: false, code, message });

/**
 * A taxa de performance faz sentido? Com taxa, a régua, a periodicidade e o método são
 * obrigatórios; `percentual` pede quanto do índice e `spread` pede o spread; `indice` não leva
 * valor. Sem taxa, a régua e o resto ficam vazios.
 */
export function checkPerformance(p: Performance): SheetCheck {
  if (p.fee === null) {
    const rest = [p.hurdleKind, p.hurdleIndex, p.hurdleValue, p.period, p.method];
    if (rest.some((v) => v !== null) || p.highWaterMark !== null) {
      return refuse(
        'PERFORMANCE_SEM_TAXA',
        'Informe a taxa de performance, ou deixe a régua, a periodicidade e o método em branco.',
      );
    }
    return { ok: true };
  }
  if (!p.hurdleKind || !p.hurdleIndex) {
    return refuse(
      'PERFORMANCE_SEM_REGUA',
      'A taxa de performance precisa da régua: o índice e a forma (índice, % do índice ou índice + spread).',
    );
  }
  if (p.hurdleKind === 'percentual' && (p.hurdleValue === null || p.hurdleValue <= 0)) {
    return refuse('PERFORMANCE_SEM_PERCENTUAL', 'Diga quanto do índice (100 para 100% do CDI).');
  }
  if (p.hurdleKind === 'spread' && (p.hurdleValue === null || p.hurdleValue === 0)) {
    return refuse('PERFORMANCE_SEM_SPREAD', 'Diga o spread ao ano (2 para índice + 2% a.a.).');
  }
  if (p.hurdleKind === 'indice' && p.hurdleValue !== null) {
    return refuse(
      'PERFORMANCE_INDICE_COM_VALOR',
      'Na régua "índice", não há percentual nem spread: escolha "% do índice" ou "índice + spread".',
    );
  }
  if (!p.period || !p.method) {
    return refuse(
      'PERFORMANCE_SEM_PERIODO',
      'A taxa de performance precisa da periodicidade e do método de cálculo.',
    );
  }
  return { ok: true };
}

const samePerformance = (a: Performance, b: Performance) =>
  (Object.keys(NO_PERFORMANCE) as (keyof Performance)[]).every((key) => a[key] === b[key]);

export type FundSheetPatch = Partial<Omit<FundSheet, 'performance'>> & {
  performance?: Performance;
};

/** Aplica a edição da ficha do fundo: o que mudou, por grupo. Ausente não muda; nulo limpa. */
export function applyFundSheetPatch(
  current: FundSheet,
  patch: FundSheetPatch,
): { sheet: FundSheet; changed: string[] } | { error: SheetCheck & { ok: false } } {
  const sheet: FundSheet = { ...current };
  const changed = new Set<string>();
  if (patch.performance && !samePerformance(patch.performance, current.performance)) {
    sheet.performance = patch.performance;
    changed.add('performance');
  }
  for (const key of ['maxAdministrationFee', 'exitFee'] as const) {
    if (patch[key] !== undefined && patch[key] !== current[key]) {
      sheet[key] = patch[key];
      changed.add('extraFees');
    }
  }
  for (const key of [
    'anbimaClass',
    'targetAudience',
    'taxation',
    'inceptionDate',
    'notes',
  ] as const) {
    if (patch[key] !== undefined && patch[key] !== current[key]) {
      sheet[key] = patch[key];
      changed.add(key);
    }
  }
  if (
    patch.ratingAgency !== undefined &&
    (patch.ratingAgency.cnpj !== current.ratingAgency.cnpj ||
      patch.ratingAgency.name !== current.ratingAgency.name)
  ) {
    sheet.ratingAgency = patch.ratingAgency;
    changed.add('ratingAgency');
  }
  for (const key of ['minInitialInvestment', 'minMovement', 'minBalance'] as const) {
    if (patch[key] !== undefined && patch[key] !== current[key]) {
      sheet[key] = patch[key];
      changed.add('minimums');
    }
  }
  const check = checkPerformance(sheet.performance);
  if (!check.ok) return { error: check };
  if (sheet.ratingAgency.name && !sheet.ratingAgency.cnpj) {
    return {
      error: {
        ok: false,
        code: 'PRESTADOR_SEM_CNPJ',
        message: 'A agência de rating se identifica pelo CNPJ: informe o CNPJ junto com o nome.',
      },
    };
  }
  return { sheet, changed: [...changed] };
}

export type ClassSheetPatch = Partial<Omit<ClassSheet, 'performance' | 'terms'>> & {
  performance?: Performance;
  terms?: Partial<Terms>;
};

/** Aplica a edição da ficha da subclasse; os prazos seguem a regra do fundo (contagem obrigatória). */
export function applyClassSheetPatch(
  current: ClassSheet,
  patch: ClassSheetPatch,
): { sheet: ClassSheet; changed: string[] } | { error: SheetCheck & { ok: false } } {
  const sheet: ClassSheet = { ...current, terms: { ...current.terms } };
  const changed = new Set<string>();
  if (patch.performance && !samePerformance(patch.performance, current.performance)) {
    sheet.performance = patch.performance;
    changed.add('performance');
  }
  for (const key of ['maxAdministrationFee', 'exitFee'] as const) {
    if (patch[key] !== undefined && patch[key] !== current[key]) {
      sheet[key] = patch[key];
      changed.add('extraFees');
    }
  }
  for (const key of ['targetAudience', 'taxation', 'notes'] as const) {
    if (patch[key] !== undefined && patch[key] !== current[key]) {
      sheet[key] = patch[key];
      changed.add(key);
    }
  }
  if (patch.terms) {
    for (const key of Object.keys(NO_TERMS) as (keyof Terms)[]) {
      const value = patch.terms[key];
      if (value !== undefined && value !== current.terms[key]) {
        Object.assign(sheet.terms, { [key]: value });
        changed.add('terms');
      }
    }
  }
  const check = checkPerformance(sheet.performance);
  if (!check.ok) return { error: check };
  const hasDays = (
    [
      'applicationQuotaDays',
      'applicationSettlementDays',
      'redemptionQuotaDays',
      'redemptionSettlementDays',
    ] as const
  ).some((key) => sheet.terms[key] !== null);
  if (hasDays && !sheet.terms.termsDayCount) {
    return {
      error: {
        ok: false,
        code: 'PRAZO_SEM_CONTAGEM',
        message: 'Diga se os prazos contam em dias úteis ou corridos.',
      },
    };
  }
  if (!hasDays && sheet.terms.termsDayCount) {
    sheet.terms.termsDayCount = null;
    changed.add('terms');
  }
  return { sheet, changed: [...changed] };
}

/** Marca a fonte manual nos grupos que mudaram (prefixo `ficha.` para não colidir). */
export function sheetSources(
  current: Record<string, FieldSource>,
  changed: string[],
  by: { author: string | null; at: Date },
): Record<string, FieldSource> {
  const manual: FieldSource = { fonte: 'manual', autor: by.author, em: by.at.toISOString() };
  const next = { ...current };
  for (const group of changed) next[`ficha.${group}`] = manual;
  return next;
}

/* ------------------------------ subclasse sobre o fundo ------------------------------ */

/** De onde veio cada campo da ficha efetiva: da subclasse ou do fundo. */
export type Origin = 'classe' | 'fundo';

export interface Effective<T> {
  value: T;
  origin: Origin;
}

const pick = <T>(classValue: T | null, fundValue: T | null): Effective<T | null> =>
  classValue !== null
    ? { value: classValue, origin: 'classe' }
    : { value: fundValue, origin: 'fundo' };

export interface FundLevel {
  managementFee: number | null;
  administrationFee: number | null;
  custodyFee: number | null;
  terms: Terms;
  sheet: FundSheet;
}

export interface ClassLevel {
  managementFee: number | null;
  administrationFee: number | null;
  custodyFee: number | null;
  sheet: ClassSheet;
}

/**
 * A ficha que vale para a subclasse (regra 4): campo a campo, o da subclasse quando preenchido;
 * senão o do fundo. A taxa de performance e os prazos valem em bloco (uma régua sem a taxa da
 * subclasse não faz sentido sozinha).
 */
export function effectiveSheet(fund: FundLevel, klass: ClassLevel) {
  const classTerms = Object.values(klass.sheet.terms).some((v) => v !== null);
  const classPerformance = klass.sheet.performance.fee !== null;
  return {
    managementFee: pick(klass.managementFee, fund.managementFee),
    administrationFee: pick(klass.administrationFee, fund.administrationFee),
    custodyFee: pick(klass.custodyFee, fund.custodyFee),
    maxAdministrationFee: pick(klass.sheet.maxAdministrationFee, fund.sheet.maxAdministrationFee),
    exitFee: pick(klass.sheet.exitFee, fund.sheet.exitFee),
    targetAudience: pick(klass.sheet.targetAudience, fund.sheet.targetAudience),
    taxation: pick(klass.sheet.taxation, fund.sheet.taxation),
    performance: classPerformance
      ? { value: klass.sheet.performance, origin: 'classe' as Origin }
      : { value: fund.sheet.performance, origin: 'fundo' as Origin },
    terms: classTerms
      ? { value: klass.sheet.terms, origin: 'classe' as Origin }
      : { value: fund.terms, origin: 'fundo' as Origin },
    notes: pick(klass.sheet.notes, fund.sheet.notes),
  };
}
