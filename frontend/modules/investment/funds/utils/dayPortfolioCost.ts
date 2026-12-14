import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import type { CostStatus, DayPortfolio } from '../schemas/funds.schemas';

/**
 * Como a Posição do dia mostra o custo médio histórico e o resultado acumulado. A conta é do motor
 * `positionCost` (ADR 0008): aqui só se escreve o que ele devolveu, com a razão quando não há custo.
 */

type Line = DayPortfolio['linhas'][number];
type Summary = DayPortfolio['resultado_acumulado'];

/** Por que a posição está sem custo, na linguagem de quem sobe a carteira. */
export const COST_STATUS_REASONS: Record<CostStatus, string> = {
  calculado: '',
  sem_instrumento: 'O ativo ainda não está identificado no cadastro: não há histórico a seguir.',
  sem_historico: 'Nenhuma carteira anterior traz o ativo com quantidade e preço.',
  quantidade_nao_explicada:
    'A quantidade mudou desde a primeira carteira sem compra, venda ou evento decidido: o custo não é deduzido.',
  preco_ausente: 'Uma compra confirmada ou a primeira carteira não traz o preço.',
  evento_sem_custo: 'Um evento "Outro" mudou a quantidade sem dizer o que fez com o custo.',
  posicao_vendida: 'Posição vendida: o custo médio não se aplica.',
  nao_se_aplica: 'Caixa e o que não tem quantidade não têm custo a comparar.',
};

const BASIS_LABELS = {
  pu_de_compra: 'o PU de compra do arquivo',
  primeira_carteira: 'o PU da primeira carteira publicada com o ativo',
  movimentacao: 'o preço da compra confirmada',
} as const;

/** A explicação que acompanha o número: de onde saiu o custo, ou por que não há. */
export function costExplanation(line: Line): string {
  if (line.custo_situacao !== 'calculado') return COST_STATUS_REASONS[line.custo_situacao];
  const average =
    line.custo_medio === null ? 'Custo' : `Custo médio de ${formatNumber(line.custo_medio, 6)}`;
  const since = line.custo_desde ? ` desde ${formatDate(line.custo_desde)}` : '';
  const basis = line.custo_base ? `, partindo d${BASIS_LABELS[line.custo_base]}` : '';
  return `${average} por unidade${since}${basis}.`;
}

/** O cartão "Resultado Acumulado Total": o valor e a cobertura. */
export function totalResultFigure(summary: Summary): { value: string; context: string } {
  if (summary.ativos_aplicaveis === 0) {
    return { value: '—', context: 'Nenhuma posição com custo a comparar' };
  }
  if (summary.ativos_com_custo === 0) {
    return { value: '—', context: `Nenhum dos ${summary.ativos_aplicaveis} ativos tem custo` };
  }
  const coverage = `${summary.ativos_com_custo} de ${summary.ativos_aplicaveis} ativos com custo`;
  return {
    value: formatCurrency(summary.total),
    context: summary.completo ? coverage : `Parcial: ${coverage}`,
  };
}
