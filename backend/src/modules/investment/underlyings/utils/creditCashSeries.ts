import type { MonthlyCashFact } from './creditPayments';

/**
 * As séries de pagamento da carteira de crédito: recebimentos por mês, rastro de inadimplência por
 * safra de vencimento e a cobertura do dado (pedido do usuário de 10/12/2026). Função pura: lê os
 * fatos por veículo e mês e devolve o resultado; a tela não soma nada (ADR 0008).
 *
 * Diferença em relação ao painel antigo: a lacuna aparece como lacuna. O painel tratava o mês sem
 * número como zero, e um mês que ninguém apurou virava "não recebeu nada". Aqui o mês sem fato sai
 * com `known: false`, e a cobertura lista os meses que faltam entre o primeiro e o último.
 *
 * Versão do motor: `1.0.0`.
 */

export const CASH_SERIES_ENGINE_VERSION = '1.0.0';

export interface ReceiptPoint {
  /** `AAAA-MM`. */
  month: string;
  value: number;
  /** Algum veículo do escopo tem fato de recebimento neste mês. */
  known: boolean;
}

export interface ReceiptSeries {
  vehicle: string | null;
  points: ReceiptPoint[];
  /** Média dos meses apurados dentre os últimos 12 pontos: a linha de referência. O mês sem dado não entra. */
  average: number | null;
  /** Quantos meses apurados entraram na média. */
  averageOver: number;
  /** Soma de tudo o que a série cobre. */
  total: number;
}

export interface VintagePoint {
  month: string;
  paid: number;
  overdue: number;
  /** Do que venceu no mês, o % pago e o % em aberto (somam 100). */
  pctPaid: number;
  pctOverdue: number;
}

export interface VintageSeries {
  vehicle: string | null;
  points: VintagePoint[];
}

export interface CashCoverage {
  vehicle: string;
  first: string;
  last: string;
  /** Meses entre o primeiro e o último sem nenhum fato de recebimento. */
  missingMonths: string[];
  /** Quantos meses têm fato de recebimento. */
  monthsWithData: number;
}

const monthIndex = (month: string) => {
  const [year, number] = month.split('-').map(Number);
  return year * 12 + (number - 1);
};
const monthOf = (index: number) =>
  `${String(Math.floor(index / 12)).padStart(4, '0')}-${String((index % 12) + 1).padStart(2, '0')}`;

const inScope = (facts: readonly MonthlyCashFact[], vehicle: string | null) =>
  vehicle === null ? facts : facts.filter((f) => f.vehicle === vehicle);

/** Soma em centavos: dinheiro em ponto flutuante deriva. */
const cents = (value: number) => Math.round(value * 100);

/**
 * O recebimento mês a mês dos últimos `months` meses, contíguos até o último mês com dado. O mês sem
 * fato entra com valor zero e `known: false`, para o gráfico desenhar a lacuna e não um "nada pago".
 */
export function receiptSeries(
  facts: readonly MonthlyCashFact[],
  vehicle: string | null,
  months = 15,
): ReceiptSeries {
  const scoped = inScope(facts, vehicle).filter((f) => f.received !== null);
  if (scoped.length === 0) {
    return { vehicle, points: [], average: null, averageOver: 0, total: 0 };
  }

  const byMonth = new Map<string, number>();
  for (const fact of scoped) {
    byMonth.set(fact.month, (byMonth.get(fact.month) ?? 0) + cents(fact.received ?? 0));
  }
  const indexes = [...byMonth.keys()].map(monthIndex);
  const last = Math.max(...indexes);
  // Não se desenha mês antes do primeiro dado: o histórico começa onde começa.
  const first = Math.max(last - months + 1, Math.min(...indexes));
  const points: ReceiptPoint[] = [];
  for (let index = first; index <= last; index++) {
    const month = monthOf(index);
    const value = byMonth.get(month);
    points.push({ month, value: (value ?? 0) / 100, known: value !== undefined });
  }

  // A média é sobre os meses apurados dentre os últimos 12: o mês sem dado não entra como zero.
  const window = points.slice(-12).filter((point) => point.known);
  const sum = window.reduce((total, point) => total + cents(point.value), 0);
  return {
    vehicle,
    points,
    average: Math.round(sum / window.length) / 100,
    averageOver: window.length,
    total: points.reduce((total, point) => total + cents(point.value), 0) / 100,
  };
}

/**
 * O rastro: para cada mês de vencimento, quanto das parcelas que venciam nele já foi pago e quanto
 * segue em aberto na data-base do arquivo. Os últimos `months` meses que têm safra apurada.
 */
export function vintageSeries(
  facts: readonly MonthlyCashFact[],
  vehicle: string | null,
  months = 15,
): VintageSeries {
  const byMonth = new Map<string, { paid: number; overdue: number }>();
  for (const fact of inScope(facts, vehicle)) {
    if (fact.vintagePaid === null && fact.vintageOverdue === null) continue;
    const current = byMonth.get(fact.month) ?? { paid: 0, overdue: 0 };
    current.paid += cents(fact.vintagePaid ?? 0);
    current.overdue += cents(fact.vintageOverdue ?? 0);
    byMonth.set(fact.month, current);
  }
  const points = [...byMonth.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .slice(-months)
    .map(([month, value]): VintagePoint => {
      const total = value.paid + value.overdue;
      return {
        month,
        paid: value.paid / 100,
        overdue: value.overdue / 100,
        pctPaid: total > 0 ? (value.paid / total) * 100 : 0,
        pctOverdue: total > 0 ? (value.overdue / total) * 100 : 0,
      };
    });
  return { vehicle, points };
}

/** O que cada veículo cobre e que meses faltam: base do calendário de dados. */
export function cashCoverage(facts: readonly MonthlyCashFact[]): CashCoverage[] {
  const names = [...new Set(facts.map((f) => f.vehicle))].sort((a, b) => a.localeCompare(b));
  const result: CashCoverage[] = [];
  for (const vehicle of names) {
    const months = [
      ...new Set(
        facts.filter((f) => f.vehicle === vehicle && f.received !== null).map((f) => f.month),
      ),
    ].sort();
    if (months.length === 0) continue;
    const have = new Set(months);
    const missing: string[] = [];
    for (
      let index = monthIndex(months[0]);
      index <= monthIndex(months[months.length - 1]);
      index++
    ) {
      const month = monthOf(index);
      if (!have.has(month)) missing.push(month);
    }
    result.push({
      vehicle,
      first: months[0],
      last: months[months.length - 1],
      missingMonths: missing,
      monthsWithData: months.length,
    });
  }
  return result;
}
