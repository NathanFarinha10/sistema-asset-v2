import { fileName, xlsxSheet, type XlsxSheet } from '@/shared/lib/exportXlsx';
import { formatDate } from '@/shared/utils/format';

import type { DayPortfolio } from '../schemas/funds.schemas';

import { SOURCE_LABELS } from './fundView';

/**
 * A carteira do dia em Excel (pacote pagina-fundo, "Arquivos que a página gera"): a aba
 * "Ativos" e a aba "Provisões", com o contexto em cima (fundo, subclasse, data, fonte,
 * validação de valores). Os valores são números formatados nas células.
 */

type Line = DayPortfolio['linhas'][number];
type Provision = DayPortfolio['provisoes'][number];

export function dayPortfolioSheets(
  data: DayPortfolio,
  context: { fundName: string; className: string }
) {
  const header: [string, string | number][] = [
    ['Fundo', context.fundName],
    ['Subclasse', context.className],
    ['Data da carteira', formatDate(data.carteira.data)],
    ['Fonte', SOURCE_LABELS[data.carteira.fonte] ?? data.carteira.fonte],
    ['Validação de valores', data.carteira.concilia ? 'Valores conferidos' : 'Valores divergentes'],
    ['PL', data.carteira.pl],
  ];
  const assets: XlsxSheet<Line> = {
    name: 'Ativos',
    header,
    rows: data.linhas,
    columns: [
      { title: 'Ativo', value: (l) => l.descricao, width: 40 },
      { title: 'Código', value: (l) => l.codigo },
      { title: 'ISIN', value: (l) => l.isin, width: 14 },
      { title: 'Tipo do ativo', value: (l) => l.classe_ativo?.nome ?? null, width: 20 },
      { title: 'Bloco', value: (l) => l.bloco },
      { title: 'Emissor (CNPJ)', value: (l) => l.emissor_cnpj, width: 16 },
      { title: 'Quantidade', value: (l) => l.quantidade, kind: 'quantidade', width: 18 },
      { title: 'PU', value: (l) => l.pu, kind: 'quantidade', width: 18 },
      { title: 'Valor', value: (l) => l.valor, kind: 'moeda', width: 18 },
      { title: '% do PL', value: (l) => l.pct_pl, kind: 'percentual' },
      { title: 'Indexador', value: (l) => l.indexador },
      { title: 'Taxa (%)', value: (l) => l.taxa, kind: 'numero' },
      { title: 'Vencimento', value: (l) => l.vencimento, kind: 'data' },
      { title: 'PDD (%)', value: (l) => l.pdd_pct, kind: 'percentual' },
      { title: 'PDD (R$)', value: (l) => l.pdd_valor, kind: 'moeda', width: 18 },
      { title: 'Custo médio', value: (l) => l.custo_medio, kind: 'quantidade', width: 18 },
      {
        title: 'Rentabilidade acumulada (%)',
        value: (l) => l.rentabilidade_acumulada_pct,
        kind: 'percentual',
        width: 22,
      },
      {
        title: 'Resultado acumulado (R$)',
        value: (l) => l.resultado_acumulado,
        kind: 'moeda',
        width: 22,
      },
    ],
  };
  const provisions: XlsxSheet<Provision> = {
    name: 'Provisões',
    header,
    rows: data.provisoes,
    columns: [
      { title: 'Código', value: (p) => p.codigo },
      { title: 'Identificação', value: (p) => p.apelido },
      {
        title: 'Sentido',
        value: (p) => (p.sentido === 'C' ? 'A receber' : p.sentido === 'D' ? 'A pagar' : null),
      },
      { title: 'Data', value: (p) => p.data, kind: 'data' },
      { title: 'Valor', value: (p) => p.valor, kind: 'moeda', width: 18 },
    ],
  };
  return {
    name: fileName('carteira', context.fundName, context.className, data.carteira.data),
    sheets: [xlsxSheet(assets), xlsxSheet(provisions)],
  };
}
