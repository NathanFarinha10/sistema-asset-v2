import { annualIrr } from './irr';

/**
 * O controle automático de aportes e retorno de capital (pacote real-estate-equity, regra 1.7).
 * Função pura.
 *
 * ATENÇÃO ao que isto é: NÃO controla passivo nem cotista, e não lê carteira. Espelha a mecânica da
 * planilha de fluxos: o caixa da SPE nunca pode ficar negativo, então calcula quanto o investidor
 * PRECISA aportar em cada mês (a "Necessidade de Investimento", coluna BJ) e quanto PODE ser
 * devolvido (o "Retorno", coluna BM). É capital modelado sobre o fluxo do projeto, não
 * movimentação de caixa.
 *
 * Regra de chamada: aporta exatamente o que falta para o acumulado do fluxo não ficar negativo.
 * Regra de devolução: devolve o excedente sustentável, LIMITADO ao menor saldo projetado dali até o
 * fim, para não devolver hoje o caixa de que o projeto precisa amanhã.
 */

export const CAPITAL_CONTROL_METHOD_VERSION = '1.0.0';

export interface CapitalControlRow {
  /** O mês do fluxo, como veio (`AAAA-MM` ou `AAAA-MM-DD`). */
  month: string;
  netCashFlow: number;
  cumulativeCashFlow: number;
  /** O aporte necessário no mês (negativo: saída do investidor). */
  capitalCall: number;
  /** O caixa do projeto depois do aporte e da devolução. */
  afterInvestment: number;
  cashSurplus: number;
  /** A devolução ao investidor (positiva). */
  distribution: number;
  cashOnCash: number;
  cashOnCashCumulative: number;
}

export interface CapitalControlResult {
  applicable: boolean;
  rows: CapitalControlRow[];
  /** O capital chamado (positivo). */
  totalCalled: number;
  /** O capital devolvido (positivo). */
  totalReturned: number;
  /** Chamado menos devolvido. */
  netInvested: number;
  /** A maior exposição de caixa do investidor (positiva). */
  peakExposure: number;
  peakExposureMonth: string | null;
  firstCallMonth: string | null;
  firstReturnMonth: string | null;
  /** O mês em que o cash-on-cash acumulado vira positivo. */
  paybackMonth: string | null;
  /** A TIR anual do fluxo cash-on-cash; nula sem TIR utilizável. */
  irr: number | null;
}

const TINY = 1e-6;

const EMPTY: CapitalControlResult = {
  applicable: false,
  rows: [],
  totalCalled: 0,
  totalReturned: 0,
  netInvested: 0,
  peakExposure: 0,
  peakExposureMonth: null,
  firstCallMonth: null,
  firstReturnMonth: null,
  paybackMonth: null,
  irr: null,
};

/**
 * Deriva aportes e devoluções do fluxo de caixa do projeto. `net` deve ser o fluxo mensal já
 * líquido de financiamento.
 */
export function runCapitalControl(
  netCashFlow: readonly { month: string; net: number }[],
): CapitalControlResult {
  const flows = [...netCashFlow].sort((a, b) => a.month.localeCompare(b.month));
  if (flows.length === 0) return EMPTY;
  const n = flows.length;

  // 1ª passada: aportes que mantêm o caixa do projeto em zero (negativo = aporte do investidor).
  const calls = new Array<number>(n).fill(0);
  let cumulativeFlow = 0;
  let calledCumulative = 0;
  const cumulative: number[] = [];
  for (let i = 0; i < n; i++) {
    cumulativeFlow += flows[i].net;
    cumulative.push(cumulativeFlow);
    // Caixa disponível = fluxo acumulado − aportes já feitos (os aportes são negativos).
    const available = cumulativeFlow - calledCumulative;
    if (available < -TINY) {
      calls[i] = available; // aporta exatamente o que falta
      calledCumulative += calls[i];
    }
  }

  // O caixa do projeto depois dos aportes, mês a mês.
  const afterCalls = new Array<number>(n).fill(0);
  let cash = 0;
  for (let i = 0; i < n; i++) {
    cash += flows[i].net - calls[i];
    afterCalls[i] = cash;
  }

  // O mínimo futuro do caixa, a partir de cada mês: o teto do que dá para devolver.
  const minAhead = new Array<number>(n).fill(0);
  let running = Infinity;
  for (let i = n - 1; i >= 0; i--) {
    running = Math.min(running, afterCalls[i]);
    minAhead[i] = running;
  }

  // 2ª passada: devolve o excedente sustentável.
  const distributions = new Array<number>(n).fill(0);
  let returnedCumulative = 0;
  for (let i = 0; i < n; i++) {
    const canReturn = Math.max(0, minAhead[i]) - returnedCumulative;
    if (canReturn > TINY) {
      distributions[i] = canReturn;
      returnedCumulative += canReturn;
    }
  }

  const rows: CapitalControlRow[] = [];
  let cashOnCashCumulative = 0;
  let previousSurplus = 0;
  let returnedSoFar = 0;
  let peak = 0;
  let peakMonth: string | null = null;
  let firstCall: string | null = null;
  let firstReturn: string | null = null;
  let payback: string | null = null;
  for (let i = 0; i < n; i++) {
    const cashOnCash = calls[i] + distributions[i];
    cashOnCashCumulative += cashOnCash;
    const cashSurplus = flows[i].net - calls[i] + previousSurplus - distributions[i];
    previousSurplus = cashSurplus;
    returnedSoFar += distributions[i];

    if (calls[i] < -TINY && firstCall === null) firstCall = flows[i].month;
    if (distributions[i] > TINY && firstReturn === null) firstReturn = flows[i].month;
    if (cashOnCashCumulative < peak) {
      peak = cashOnCashCumulative;
      peakMonth = flows[i].month;
    }
    if (payback === null && cashOnCashCumulative > TINY) payback = flows[i].month;

    rows.push({
      month: flows[i].month,
      netCashFlow: flows[i].net,
      cumulativeCashFlow: cumulative[i],
      capitalCall: calls[i],
      afterInvestment: afterCalls[i] - returnedSoFar,
      cashSurplus,
      distribution: distributions[i],
      cashOnCash,
      cashOnCashCumulative,
    });
  }

  const totalCalled = -calls.reduce((acc, v) => acc + v, 0);
  const totalReturned = distributions.reduce((acc, v) => acc + v, 0);
  return {
    applicable: true,
    rows,
    totalCalled,
    totalReturned,
    netInvested: totalCalled - totalReturned,
    peakExposure: -peak,
    peakExposureMonth: peakMonth,
    firstCallMonth: firstCall,
    firstReturnMonth: firstReturn,
    paybackMonth: payback,
    irr: annualIrr(rows.map((r) => ({ month: r.month, value: r.cashOnCash }))),
  };
}
