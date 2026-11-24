import { monthsBetween } from './months';

/**
 * O valor presente do fluxo que falta (pacote real-estate-equity, regra 1.2). O DCF não inventa
 * projeção: desconta o fluxo que o projeto já tem, da data-base para a frente.
 */

export const DCF_METHOD_VERSION = '1.0.0';

export interface DcfMonth {
  month: string;
  /** Meses à frente da data-base; 0 é o próprio mês. */
  t: number;
  flow: number;
  factor: number;
  presentValue: number;
}

export interface DcfResult {
  /** O valor presente do fluxo que ainda está por vir. */
  presentValue: number;
  /** A soma nominal dos mesmos fluxos, para a tela mostrar o que o desconto tirou. */
  nominal: number;
  months: DcfMonth[];
  firstMonth: string | null;
  lastMonth: string | null;
  /** A parte do valor presente que vem da perpetuidade, quando ela é usada. */
  perpetuityPresentValue: number;
}

export interface DcfOptions {
  /** O crescimento da perpetuidade de Gordon (% a.a.); em incorporação o fluxo tem fim e não se usa. */
  perpetuityGrowthPct?: number | null;
}

/**
 * Valor presente do fluxo que falta.
 *
 * - **Fluxo passado não entra:** ele já virou caixa, e somá-lo ao valor da posição contaria duas
 *   vezes o que já foi distribuído. O mês da data-base entra (t = 0, sem desconto).
 * - **A taxa entra ao ano e vira taxa mensal por equivalência composta** (`(1+i)^(1/12)−1`), não
 *   dividida por doze: dividir superestimaria o desconto de um fluxo longo em vários pontos.
 * - **Impostos:** o DCF não ajusta nada; o fluxo da planilha já carrega a rubrica de impostos.
 * - **Perpetuidade (Gordon)** só entra se pedida e só se a taxa for maior que o crescimento: caso
 *   contrário o valor terminal seria negativo.
 */
export function discountFlow(
  points: readonly { month: string; flow: number }[],
  baseDate: string,
  annualRatePct: number,
  options: DcfOptions = {},
): DcfResult {
  const baseMonth = baseDate.slice(0, 7);
  const future = [...points]
    .filter((p) => p.month >= baseMonth)
    .sort((a, b) => a.month.localeCompare(b.month));

  const rate = annualRatePct / 100;
  // Abaixo de −100% a.a. não há desconto que faça sentido.
  const monthlyRate = rate <= -1 ? 0 : Math.pow(1 + rate, 1 / 12) - 1;

  let presentValue = 0;
  let nominal = 0;
  const months: DcfMonth[] = future.map((p, index) => {
    const t = monthsBetween(baseMonth, p.month) ?? index;
    const factor = 1 / Math.pow(1 + monthlyRate, t);
    const value = p.flow * factor;
    presentValue += value;
    nominal += p.flow;
    return { month: p.month, t, flow: p.flow, factor, presentValue: value };
  });

  let perpetuityPresentValue = 0;
  const growth = (options.perpetuityGrowthPct ?? 0) / 100;
  const last = months[months.length - 1];
  if (growth !== 0 && last && rate > growth) {
    const monthlyGrowth = Math.pow(1 + growth, 1 / 12) - 1;
    const terminalValue = (last.flow * (1 + monthlyGrowth)) / (monthlyRate - monthlyGrowth);
    perpetuityPresentValue = terminalValue / Math.pow(1 + monthlyRate, last.t);
    presentValue += perpetuityPresentValue;
  }

  return {
    presentValue,
    nominal,
    months,
    firstMonth: months[0]?.month ?? null,
    lastMonth: last?.month ?? null,
    perpetuityPresentValue,
  };
}

/**
 * O mesmo DCF a taxas vizinhas. Um valor justo sem a sensibilidade esconde o que tem de frágil: em
 * fluxo longo, um ponto na taxa move o valor mais do que boa parte das premissas operacionais.
 */
export function dcfSensitivity(
  points: readonly { month: string; flow: number }[],
  baseDate: string,
  annualRatePct: number,
  steps: readonly number[] = [-2, -1, 0, 1, 2],
  options: DcfOptions = {},
): { ratePct: number; presentValue: number }[] {
  return steps.map((step) => {
    const ratePct = annualRatePct + step;
    return { ratePct, presentValue: discountFlow(points, baseDate, ratePct, options).presentValue };
  });
}
