import { fileName, xlsxSheet, type XlsxSheet } from '@/shared/lib/exportXlsx';
import { formatDate } from '@/shared/utils/format';

import type { ComparisonRow, PortfolioComparison } from '../schemas/funds.schemas';

import { CHANGE_LABELS, COMPARISON_LABELS } from './portfolioTools';

/**
 * A Comparação Diária em Excel: uma aba com as linhas que a tela mostra (a visão escolhida, do
 * maior valor para o menor), com o contexto em cima (fundo, classe, as duas datas e a variação
 * das linhas). Número sai como número e percentual em pontos percentuais.
 */
export function comparisonSheets(
  data: {
    carteira: { data: string };
    anterior: { data: string };
    totais: NonNullable<PortfolioComparison['comparacao']>['totais'];
  },
  rows: ComparisonRow[],
  context: { fundName: string; className: string; viewLabel: string }
) {
  const header: [string, string | number][] = [
    ['Fundo', context.fundName],
    ['Classe', context.className],
    ['Carteira', formatDate(data.carteira.data)],
    ['Carteira anterior', formatDate(data.anterior.data)],
    ['Visão', context.viewLabel],
    ['Variação das linhas', data.totais.variacao],
  ];
  const sheet: XlsxSheet<ComparisonRow> = {
    name: 'Comparação',
    header,
    rows,
    columns: [
      { title: 'Ativo', value: (r) => r.descricao, width: 44 },
      { title: 'Situação', value: (r) => COMPARISON_LABELS[r.categoria] },
      {
        title: 'O que mudou',
        value: (r) => r.mudancas.map((m) => CHANGE_LABELS[m]).join(', '),
        width: 24,
      },
      { title: 'Quantidade', value: (r) => r.hoje?.quantidade ?? null, kind: 'quantidade' },
      { title: 'Qtd. anterior', value: (r) => r.anterior?.quantidade ?? null, kind: 'quantidade' },
      { title: 'Δ quantidade', value: (r) => r.variacao_quantidade, kind: 'quantidade' },
      { title: 'Δ quantidade (R$)', value: (r) => r.valor_da_variacao_quantidade, kind: 'moeda' },
      { title: 'PU', value: (r) => r.hoje?.pu ?? null, kind: 'quantidade' },
      { title: 'PU anterior', value: (r) => r.anterior?.pu ?? null, kind: 'quantidade' },
      { title: 'Δ PU', value: (r) => r.variacao_pu, kind: 'quantidade' },
      { title: 'Δ PU (%)', value: (r) => r.variacao_pu_pct, kind: 'percentual' },
      { title: 'Valor', value: (r) => r.hoje?.valor ?? 0, kind: 'moeda', width: 18 },
      { title: 'Valor anterior', value: (r) => r.anterior?.valor ?? 0, kind: 'moeda', width: 18 },
      { title: 'Variação', value: (r) => r.variacao_valor, kind: 'moeda', width: 18 },
      { title: 'Variação (%)', value: (r) => r.variacao_valor_pct, kind: 'percentual' },
    ],
  };
  return {
    name: fileName('comparacao', context.fundName, context.className, data.carteira.data),
    sheets: [xlsxSheet(sheet)],
  };
}
