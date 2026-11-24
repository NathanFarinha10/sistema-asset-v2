/**
 * A série mensal de inadimplência por veículo, derivada dos fatos da servicer (pacote gestao-de-ccis,
 * seção 1.4). O sistema anterior lia três séries de constantes digitadas no código (recebimentos,
 * rastro e faixa), até 06/2026, sem fonte nem data. Aqui a série de FAIXA nasce dos fatos de cada
 * data-base: o percentual do saldo com atraso acima de 30, 60 e 90 dias, mês a mês. As de
 * recebimento e de rastro precisam do que foi pago em cada mês, que o arquivo da servicer não traz,
 * e esperam essa fonte (o histórico digitado até 06/2026 não foi carregado: a pergunta 12 do pacote,
 * se ele é o oficial, segue aberta).
 *
 * Versão do motor: `1.0.0`. Função pura.
 */

export const CREDIT_SERIES_ENGINE_VERSION = '1.0.0';

/** Um fato da servicer já com a correção do analista por cima. */
export interface SeriesFact {
  instrumentId: string;
  vehicle: string | null;
  /** `AAAA-MM-DD`. */
  dataBase: string;
  balance: number;
  daysPastDue: number | null;
  overdueAmount: number | null;
}

export interface DelinquencyPoint {
  /** `AAAA-MM`. */
  month: string;
  /** A data-base mais recente do mês entre as CCIs do ponto. */
  dataBase: string;
  /** Quantas CCIs entram no ponto. */
  count: number;
  balance: number;
  /** Saldo dos contratos com atraso acima de 30, 60 e 90 dias. */
  over30: number;
  over60: number;
  over90: number;
  p30: number;
  p60: number;
  p90: number;
  overdueAmount: number;
  /** O valor vencido sobre o saldo (a parcela, não o contrato). */
  pctOverdue: number;
}

export interface DelinquencySeries {
  vehicle: string | null;
  points: DelinquencyPoint[];
}

const amount = (value: number | null): number => value ?? 0;
const monthOf = (dataBase: string) => dataBase.slice(0, 7);

/**
 * A série de um veículo (ou da carteira toda, com `vehicle` nulo). Em cada mês entra o fato mais
 * recente de cada CCI naquele mês: uma CCI com duas data-bases no mesmo mês conta uma vez só. Mês sem
 * fato não aparece (a série não inventa ponto), e o mês sem saldo não divide por zero.
 */
export function delinquencySeries(
  facts: readonly SeriesFact[],
  vehicle: string | null,
): DelinquencySeries {
  const scoped = vehicle === null ? facts : facts.filter((f) => f.vehicle === vehicle);

  const latestOfMonth = new Map<string, SeriesFact>();
  for (const fact of scoped) {
    const key = `${monthOf(fact.dataBase)}|${fact.instrumentId}`;
    const current = latestOfMonth.get(key);
    if (!current || fact.dataBase > current.dataBase) latestOfMonth.set(key, fact);
  }

  const months = new Map<string, SeriesFact[]>();
  for (const [key, fact] of latestOfMonth) {
    const month = key.slice(0, 7);
    months.set(month, [...(months.get(month) ?? []), fact]);
  }

  const points = [...months.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([month, list]): DelinquencyPoint => {
      let balance = 0;
      let over30 = 0;
      let over60 = 0;
      let over90 = 0;
      let overdue = 0;
      let dataBase = '';
      for (const fact of list) {
        const own = fact.balance;
        const days = amount(fact.daysPastDue);
        balance += own;
        if (days > 30) over30 += own;
        if (days > 60) over60 += own;
        if (days > 90) over90 += own;
        overdue += amount(fact.overdueAmount);
        if (fact.dataBase > dataBase) dataBase = fact.dataBase;
      }
      const pct = (part: number) => (balance > 0 ? (part / balance) * 100 : 0);
      return {
        month,
        dataBase,
        count: list.length,
        balance,
        over30,
        over60,
        over90,
        p30: pct(over30),
        p60: pct(over60),
        p90: pct(over90),
        overdueAmount: overdue,
        pctOverdue: pct(overdue),
      };
    });

  return { vehicle, points };
}

/** A série de cada veículo presente nos fatos, do maior saldo mais recente para o menor, e a da carteira. */
export function delinquencyByVehicle(facts: readonly SeriesFact[]): {
  all: DelinquencySeries;
  vehicles: DelinquencySeries[];
} {
  const names = [...new Set(facts.map((f) => f.vehicle).filter((v): v is string => !!v))];
  const vehicles = names
    .map((name) => delinquencySeries(facts, name))
    .sort((a, b) => {
      const last = (s: DelinquencySeries) => s.points[s.points.length - 1]?.balance ?? 0;
      return last(b) - last(a) || (a.vehicle ?? '').localeCompare(b.vehicle ?? '');
    });
  return { all: delinquencySeries(facts, null), vehicles };
}
