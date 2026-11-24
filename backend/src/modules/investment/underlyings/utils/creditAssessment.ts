import {
  CREDIT_INDICATORS_ENGINE_VERSION,
  concentration,
  creditKpis,
  dataBaseOf,
  type CreditKpis,
} from './creditIndicators';
import type { CreditConfiguration } from './creditMethodology';
import {
  CREDIT_PROVISION_ENGINE_VERSION,
  isEligible,
  portfolioProvision,
  provisionOf,
  type PortfolioProvision,
} from './creditProvision';
import { CREDIT_RATING_ENGINE_VERSION, assessCredit, ltvOf } from './creditRating';
import type { CreditExposure, PillarScore } from './creditTypes';

/**
 * Uma execução do motor de crédito sobre a carteira (ADR 0008): as exposições (a entrada) passam
 * pela metodologia (a versão) e viram o resultado de cada CCI e o resumo da carteira. É função
 * pura e determinística; quem grava a execução (entradas, versão e saída) é o service, e a tela lê
 * o que foi gravado, nunca refaz a conta.
 */

/**
 * ssessment é o formato da execução (o que cada item guarda): 1.1.0 passou a guardar o LTV e a nota
 * de cada pilar e critério, para a tela ler o resultado em vez de refazer a conta.
 */
export const CREDIT_ASSESSMENT_FORMAT_VERSION = '1.1.0';

export const CREDIT_ENGINE_VERSIONS = {
  assessment: CREDIT_ASSESSMENT_FORMAT_VERSION,
  rating: CREDIT_RATING_ENGINE_VERSION,
  provision: CREDIT_PROVISION_ENGINE_VERSION,
  indicators: CREDIT_INDICATORS_ENGINE_VERSION,
} as const;

export interface CreditAssessmentItem {
  instrumentId: string;
  code: string;
  /** O LTV da CCI, em % (uma definição só: creditRating.ltvOf); nulo sem garantia. */
  ltv: number | null;
  rating: {
    score: number | null;
    rating: string | null;
    published: string | null;
    manual: string | null;
    grade: string | null;
    coverage: number;
    preliminary: boolean;
    declaredDefault: boolean;
    spreadBps: number | null;
    ceilings: { rating: string; reason: string }[];
    /** A nota de cada pilar e de cada critério, com o peso e a cobertura que ela teve. */
    pillars: PillarScore[];
  };
  provision: {
    bandId: string;
    pct: number;
    days: number;
    ownDays: number;
    amount: number;
    dragged: boolean;
    dragEffect: number;
  };
  eligible: boolean;
}

export interface CreditAssessmentSummary {
  /** A data-base comum das CCIs; nula quando os meses divergem (e `divergentDataBase` diz isso). */
  dataBase: string | null;
  divergentDataBase: boolean;
  kpis: CreditKpis;
  provision: Omit<PortfolioProvision, 'byBand'> & {
    byBand: {
      bandId: string;
      count: number;
      balance: number;
      provision: number;
      effectivePct: number;
    }[];
  };
  concentrationTop5: number | null;
  ratingDistribution: Record<string, number>;
  /** Quantas CCIs têm rating preliminar (cobertura abaixo do mínimo da metodologia). */
  preliminaryCount: number;
}

export interface CreditAssessment {
  items: CreditAssessmentItem[];
  summary: CreditAssessmentSummary;
}

export function runCreditAssessment(
  portfolio: readonly CreditExposure[],
  config: CreditConfiguration,
): CreditAssessment {
  const items: CreditAssessmentItem[] = portfolio.map((exposure) => {
    const rating = assessCredit(exposure, config.methodology);
    const provision = provisionOf(exposure, portfolio, config);
    return {
      instrumentId: exposure.id,
      code: exposure.code,
      ltv: ltvOf(exposure),
      rating: {
        score: rating.score,
        rating: rating.rating,
        published: rating.published,
        manual: rating.manual,
        grade: rating.grade,
        coverage: rating.coverage,
        preliminary: rating.preliminary,
        declaredDefault: rating.declaredDefault,
        spreadBps: rating.spreadBps,
        ceilings: rating.ceilings,
        pillars: rating.pillars,
      },
      provision: {
        bandId: provision.band.id,
        pct: provision.pct,
        days: provision.days,
        ownDays: provision.ownDays,
        amount: provision.amount,
        dragged: provision.dragged,
        dragEffect: provision.dragEffect,
      },
      eligible: isEligible(exposure, config),
    };
  });

  const total = portfolioProvision(portfolio, portfolio, config);
  const base = dataBaseOf(portfolio);
  const distribution: Record<string, number> = {};
  for (const item of items) {
    const key = item.rating.published ?? 'sem nota';
    distribution[key] = (distribution[key] ?? 0) + 1;
  }

  return {
    items,
    summary: {
      dataBase: base.date,
      divergentDataBase: base.divergent,
      kpis: creditKpis(portfolio, portfolio, config),
      provision: {
        ...total,
        byBand: total.byBand.map((b) => ({
          bandId: b.band.id,
          count: b.count,
          balance: b.balance,
          provision: b.provision,
          effectivePct: b.effectivePct,
        })),
      },
      concentrationTop5: concentration(portfolio, config, 5),
      ratingDistribution: distribution,
      preliminaryCount: items.filter((i) => i.rating.preliminary).length,
    },
  };
}
