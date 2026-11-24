import type { PddBand } from './creditMethodology';

/**
 * O que os motores de crédito leem de uma CCI: o valor que vale (a servicer com a correção do
 * analista por cima) e as decisões da análise. Os motores são funções puras sobre isto; quem monta
 * a exposição é o service, e nenhum motor lê banco, relógio ou `req/res` (ADR 0008).
 */
export interface CreditExposure {
  id: string;
  /** O código para a tela e os testes (servicer ou CETIP). */
  code: string;
  debtor: string | null;
  vehicle: string | null;
  balance: number | null;
  /** O valor de mercado da garantia (laudo). */
  collateralValue: number | null;
  /** O colateral retido (recebíveis segurados até o LTV voltar ao alvo). */
  retainedCollateral: number | null;
  overdueAmount: number | null;
  daysPastDue: number | null;
  rate: number | null;
  duration: number | null;
  indexer: string | null;
  /** A data-base do saldo e do atraso (`AAAA-MM-DD`). */
  dataBase: string | null;
  /** A análise: o servicer não manda DSCR nem as notas qualitativas. */
  dscr: number | null;
  /** Nota qualitativa escolhida pelo analista, por id de critério. */
  qualitative: Record<string, { score: number; justification?: string }>;
  declaredDefault: boolean;
  inRecovery: boolean;
  /** O rating do comitê: prevalece na exibição e não apaga o calculado. */
  manualRating: string | null;
  manualEligible: boolean | null;
}

export interface CriterionScore {
  id: string;
  name: string;
  weight: number;
  score: number | null;
}

export interface PillarScore {
  id: string;
  name: string;
  weight: number;
  score: number | null;
  criteria: CriterionScore[];
}

export interface CeilingReason {
  rating: string;
  reason: string;
}

export interface RatingResult {
  /** Nota composta 0–100, ou nulo se nada pôde ser avaliado. */
  score: number | null;
  /** O rating pela nota, antes dos tetos. */
  band: { min: number; rating: string; label: string; grade: string } | null;
  /** O rating calculado, já com teto e default aplicados. */
  rating: string | null;
  grade: string | null;
  /** Quanto do peso total tinha nota (0–1). */
  coverage: number;
  /** Abaixo do mínimo da metodologia: o rating aparece, mas marcado como preliminar. */
  preliminary: boolean;
  pillars: PillarScore[];
  ceilings: CeilingReason[];
  /** O default foi DECLARADO (e não é só uma nota baixa que cai em D). */
  declaredDefault: boolean;
  /** O rating do comitê, quando há. */
  manual: string | null;
  /** O que se publica: o do comitê se houver, senão o calculado. */
  published: string | null;
  spreadBps: number | null;
}

export interface ProvisionResult {
  band: PddBand;
  pct: number;
  /** Os dias usados: o pior do grupo, quando há arrasto. */
  days: number;
  /** Os dias da própria CCI, para comparar com o arrastado. */
  ownDays: number;
  amount: number;
  net: number;
  dragged: boolean;
  /** Quanto o arrasto custou a mais em provisão. */
  dragEffect: number;
}
