import type { ClassSheet, FundSheet, Performance } from '../utils/fundSheet';

/**
 * Ida e volta da ficha entre as colunas do banco e o domínio, igual na leitura e na escrita
 * (fundo e subclasse têm as mesmas colunas de performance).
 */

type Decimalish = { toNumber(): number } | null;

const num = (value: Decimalish): number | null => (value === null ? null : value.toNumber());
const day = (value: Date | null) => (value ? value.toISOString().slice(0, 10) : null);

export type PerformanceColumns = {
  performanceFee: Decimalish;
  performanceHurdleKind: string | null;
  performanceHurdleIndex: string | null;
  performanceHurdleValue: Decimalish;
  performancePeriod: string | null;
  performanceMethod: string | null;
  performanceHighWaterMark: boolean | null;
};

export const performanceOf = (v: PerformanceColumns): Performance => ({
  fee: num(v.performanceFee),
  hurdleKind: v.performanceHurdleKind,
  hurdleIndex: v.performanceHurdleIndex,
  hurdleValue: num(v.performanceHurdleValue),
  period: v.performancePeriod,
  method: v.performanceMethod,
  highWaterMark: v.performanceHighWaterMark,
});

export const performanceColumns = (p: Performance) => ({
  performanceFee: p.fee,
  performanceHurdleKind: p.hurdleKind,
  performanceHurdleIndex: p.hurdleIndex,
  performanceHurdleValue: p.hurdleValue,
  performancePeriod: p.period,
  performanceMethod: p.method,
  performanceHighWaterMark: p.highWaterMark,
});

export type FundSheetColumns = PerformanceColumns & {
  maxAdministrationFee: Decimalish;
  exitFee: Decimalish;
  anbimaClass: string | null;
  targetAudience: string | null;
  taxation: string | null;
  ratingAgencyCnpj: string | null;
  ratingAgencyName: string | null;
  minInitialInvestment: Decimalish;
  minMovement: Decimalish;
  minBalance: Decimalish;
  inceptionDate: Date | null;
  notes: string | null;
};

export const fundSheetOf = (v: FundSheetColumns): FundSheet => ({
  performance: performanceOf(v),
  maxAdministrationFee: num(v.maxAdministrationFee),
  exitFee: num(v.exitFee),
  anbimaClass: v.anbimaClass,
  targetAudience: v.targetAudience,
  taxation: v.taxation,
  ratingAgency: { cnpj: v.ratingAgencyCnpj, name: v.ratingAgencyName },
  minInitialInvestment: num(v.minInitialInvestment),
  minMovement: num(v.minMovement),
  minBalance: num(v.minBalance),
  inceptionDate: day(v.inceptionDate),
  notes: v.notes,
});

export const fundSheetColumns = (s: FundSheet) => ({
  ...performanceColumns(s.performance),
  maxAdministrationFee: s.maxAdministrationFee,
  exitFee: s.exitFee,
  anbimaClass: s.anbimaClass,
  targetAudience: s.targetAudience,
  taxation: s.taxation,
  ratingAgencyCnpj: s.ratingAgency.cnpj,
  ratingAgencyName: s.ratingAgency.name,
  minInitialInvestment: s.minInitialInvestment,
  minMovement: s.minMovement,
  minBalance: s.minBalance,
  inceptionDate: s.inceptionDate ? new Date(`${s.inceptionDate}T00:00:00.000Z`) : null,
  notes: s.notes,
});

export type ClassSheetColumns = PerformanceColumns & {
  maxAdministrationFee: Decimalish;
  exitFee: Decimalish;
  targetAudience: string | null;
  taxation: string | null;
  applicationQuotaDays: number | null;
  applicationSettlementDays: number | null;
  redemptionQuotaDays: number | null;
  redemptionSettlementDays: number | null;
  termsDayCount: string | null;
  notes: string | null;
};

export const classSheetOf = (v: ClassSheetColumns): ClassSheet => ({
  performance: performanceOf(v),
  maxAdministrationFee: num(v.maxAdministrationFee),
  exitFee: num(v.exitFee),
  targetAudience: v.targetAudience,
  taxation: v.taxation,
  terms: {
    applicationQuotaDays: v.applicationQuotaDays,
    applicationSettlementDays: v.applicationSettlementDays,
    redemptionQuotaDays: v.redemptionQuotaDays,
    redemptionSettlementDays: v.redemptionSettlementDays,
    termsDayCount: v.termsDayCount,
  },
  notes: v.notes,
});

export const classSheetColumns = (s: ClassSheet) => ({
  ...performanceColumns(s.performance),
  maxAdministrationFee: s.maxAdministrationFee,
  exitFee: s.exitFee,
  targetAudience: s.targetAudience,
  taxation: s.taxation,
  ...s.terms,
  notes: s.notes,
});
