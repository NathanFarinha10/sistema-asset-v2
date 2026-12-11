import type { AutoValues } from './statements';

/** O que se lê de uma carteira publicada para sugerir a apuração. */
export interface PortfolioFigures {
  /** A data da carteira (`AAAA-MM-DD`). */
  date: string;
  netAssets: number;
  /** Ativos da carteira, com o caixa dentro; sem o a receber. */
  totalAssets: number;
  receivables: number | null;
  payables: number | null;
  /** O caixa: as linhas do bloco `caixa`. */
  cash: number;
}

/**
 * As sugestões de uma competência (pacote pagina-fundo, defeito 6: a sugestão é calculada **na
 * data da competência**, nunca com a carteira de hoje). `current` é a última carteira do mês e
 * `previous` a última antes dele. Sem a carteira anterior não há PL inicial, caixa inicial nem
 * resultado. O resultado econômico é a variação do PL menos a captação líquida: uma estimativa
 * que o analista confere, não a cota do administrador.
 */
export function suggestAutoValues(input: {
  current: PortfolioFigures | null;
  previous: PortfolioFigures | null;
  /** Aportes menos resgates com liquidação no mês. */
  netCapital: number;
}): AutoValues {
  const { current, previous, netCapital } = input;
  const out: AutoValues = { captacao_liquida: netCapital };
  if (!current) return out;

  out.pl_final = current.netAssets;
  out.ativos = current.totalAssets - current.cash;
  out.disponibilidades = current.cash;
  out.a_receber = current.receivables ?? 0;
  out.a_pagar = current.payables ?? 0;
  out.cf_saldo_final = current.cash;

  if (previous) {
    out.pl_inicial = previous.netAssets;
    out.cf_saldo_inicial = previous.cash;
    out.resultado_economico = current.netAssets - previous.netAssets - netCapital;
  }
  return out;
}
