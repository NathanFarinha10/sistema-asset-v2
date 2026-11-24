import { addMonths, monthIndex, monthOf } from './months';

/**
 * A TIR única do Real Estate Equity (pacote real-estate-equity, armadilha 10: o sistema anterior
 * tinha cinco implementações, e elas divergiam). É a de `pe-imob-helpers`, a robusta; o controle
 * de capital e o waterfall passam a usá-la.
 *
 * Não reportar é melhor do que reportar um número sem sentido: onde não há TIR utilizável, o
 * resultado é `null`, nunca zero (zero seria uma TIR de verdade).
 */

/**
 * O teto do que se reporta como TIR anual (1.000% a.a.). Acima disso a TIR deixa de ser
 * informação e vira denominador minúsculo: a safra de 2026 do sistema anterior mostrava 16.782%
 * com R$ 144 mil de capital chamado (armadilha 8). O teto de 100% ao mês da varredura protege
 * contra 409.500% a.a., não contra isto.
 */
export const IRR_REPORT_CEILING = 10;

/** Valor presente do fluxo (a primeira posição desconta um período, como na planilha). */
function npv(rate: number, cashFlow: readonly number[]): number {
  let value = 0;
  for (let i = 0; i < cashFlow.length; i++) value += cashFlow[i] / Math.pow(1 + rate, i + 1);
  return value;
}

/**
 * TIR mensal de um fluxo de uma posição por mês: varredura da faixa útil e bisseção no
 * cruzamento certo. Nulo quando não há TIR utilizável.
 *
 * - Meses vazios no começo saem antes de tudo: não mudam a raiz, mas com 230 deles (1+r)^231
 *   estoura e o VPL vira NaN. "Vazio" é relativo à escala do próprio fluxo (um centésimo de
 *   centavo numa linha-modelo da planilha não ancora a série 19 anos antes do primeiro aporte).
 * - Sem troca de sinal não existe TIR.
 * - Piso de −50% e teto de +100% ao mês. Perto de −100% o fator (1+r)^n vira zero por underflow.
 * - O VPL de uma incorporação não é monótono (obra, vendas, repasse, cauda de despesas): a
 *   varredura procura o cruzamento descendente, que é o que significa retorno.
 * - A bisseção para quando a FAIXA fica estreita, não quando o VPL fica pequeno (o VPL é em reais
 *   e a escala depende do fluxo).
 */
export function monthlyIrr(input: readonly number[]): number | null {
  const scale = Math.max(...input.map((x) => Math.abs(x)), 0);
  const noise = scale * 1e-9;
  let start = 0;
  while (start < input.length && Math.abs(input[start]) <= noise) start++;
  const cashFlow = input.slice(start);

  if (cashFlow.every((x) => x >= 0) || cashFlow.every((x) => x <= 0)) return null;

  const FLOOR = -0.5;
  const CEILING = 1.0;
  const STEP = 0.001;

  let lo = NaN;
  let hi = NaN;
  let fLo = NaN;
  let previous = npv(FLOOR, cashFlow);
  for (let r = FLOOR + STEP; r <= CEILING + 1e-12; r += STEP) {
    const current = npv(r, cashFlow);
    if (Number.isFinite(previous) && Number.isFinite(current) && previous >= 0 && current < 0) {
      lo = r - STEP;
      hi = r;
      fLo = previous;
      break;
    }
    previous = current;
  }
  if (Number.isNaN(lo)) return null;

  for (let i = 0; i < 200 && hi - lo > 1e-10; i++) {
    const mid = (lo + hi) / 2;
    const fMid = npv(mid, cashFlow);
    if (fMid === 0) return mid;
    if (fLo * fMid < 0) hi = mid;
    else {
      lo = mid;
      fLo = fMid;
    }
  }
  return (lo + hi) / 2;
}

/** A taxa mensal em taxa anual; nulo se não há taxa ou se passa do teto que se reporta. */
export function annualizeIrr(monthly: number | null): number | null {
  if (monthly === null || !Number.isFinite(monthly)) return null;
  const annual = Math.pow(1 + monthly, 12) - 1;
  return annual > IRR_REPORT_CEILING ? null : annual;
}

export interface MonthlyValue {
  /** `AAAA-MM` ou `AAAA-MM-DD`: só o mês conta. */
  month: string;
  value: number;
}

/**
 * Espalha o fluxo num vetor mensal contínuo, com zero nos meses sem movimento. `monthlyIrr`
 * conta uma posição por mês; sem isto, janeiro/24 e janeiro/25 seriam lidos como meses seguidos
 * (30% em doze meses virariam 30% ao mês).
 */
export function denseMonthly(series: readonly MonthlyValue[]): number[] {
  if (series.length === 0) return [];
  const months = series.map((p) => monthOf(p.month));
  const base = months.reduce((min, m) => (m < min ? m : min), months[0]);
  const last = months.reduce((max, m) => (m > max ? m : max), months[0]);
  const dense = new Array<number>(monthIndex(last, base) + 1).fill(0);
  series.forEach((p, i) => {
    dense[monthIndex(months[i], base)] += p.value;
  });
  return dense;
}

/** A TIR anual de um fluxo datado: densifica, acha a TIR mensal e anualiza. */
export function annualIrr(series: readonly MonthlyValue[]): number | null {
  return annualizeIrr(monthlyIrr(denseMonthly(series)));
}

/** O mês a partir do qual o vetor denso começa (útil para datar posições do fluxo denso). */
export function denseStart(series: readonly MonthlyValue[]): string | null {
  if (series.length === 0) return null;
  return series.map((p) => monthOf(p.month)).reduce((min, m) => (m < min ? m : min));
}

/** O mês de cada posição de um vetor denso que começa em `start`. */
export const monthAt = (start: string, index: number): string => addMonths(start, index);
