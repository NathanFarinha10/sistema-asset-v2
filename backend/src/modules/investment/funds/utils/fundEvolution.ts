import { quantityAtEvent, type QuotaEvent, type QuotaPoint } from '@shared/domain/quotaEvents';

/**
 * A evolução do PL e da cota de uma subclasse para o Panorama do fundo (pacote performance, regras
 * 1, 2 e 4). O gráfico mostra a cota patrimonial **como divulgada**; o retorno de qualquer tela
 * usa a cota ajustada. Por isso o Panorama conta os pagamentos ao cotista do período: são eles
 * que explicam as quedas que não são perda.
 */

export interface EvolutionPoint {
  date: string;
  netAssets: number;
  quotaValue: number;
  source: string;
}

export interface PayoutSummary {
  /** Amortizações e rendimentos registrados até o dia. */
  count: number;
  /** O total pago, somando o que tem valor. */
  total: number;
  /** Eventos sem total nem quantidade para chegar a ele: contados, mas fora do total. */
  unpriced: number;
}

/** Os pontos até o dia, em ordem de data, sem os dias de PL e cota zerados de uma vez. */
export function evolutionPoints(
  series: (QuotaPoint & { source: string })[],
  upTo: string,
): EvolutionPoint[] {
  return series
    .filter((p) => p.date <= upTo)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((p) => ({
      date: p.date,
      netAssets: p.netAssets ?? 0,
      quotaValue: p.quotaValue,
      source: p.source,
    }));
}

/**
 * Quanto foi pago ao cotista em amortização e rendimento até o dia. O total vem informado ou
 * sai do valor por cota × a quantidade de cotas do dia (ou da carteira seguinte, a mesma regra
 * do ajuste). Grupamento não é pagamento.
 */
export function payoutSummary(
  events: QuotaEvent[],
  series: QuotaPoint[],
  upTo: string,
): PayoutSummary {
  const payouts = events.filter(
    (e) => e.date <= upTo && (e.kind === 'amortizacao' || e.kind === 'rendimento'),
  );
  let total = 0;
  let unpriced = 0;
  for (const event of payouts) {
    if (event.amount !== null) {
      total += event.amount;
      continue;
    }
    const quantity = event.perQuota === null ? null : quantityAtEvent(series, event.date);
    if (event.perQuota !== null && quantity !== null) total += event.perQuota * quantity;
    else unpriced += 1;
  }
  return { count: payouts.length, total, unpriced };
}
