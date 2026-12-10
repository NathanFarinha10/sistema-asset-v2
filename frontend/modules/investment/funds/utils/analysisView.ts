import type { Figure } from '@/shared/components/ui/FiguresBand';
import { formatCurrency, formatNumber } from '@/shared/utils/format';

import type { FundAnalysis } from '../schemas/funds.schemas';

/**
 * Como a Análise › Composição se organiza segundo o que a carteira tem (pedido do usuário de
 * 10/12/2026). Os números vêm prontos do motor `fundAnalysis`; aqui só se escolhe o que abre a
 * página e em que ordem vêm as seções, e se formata.
 */
type Ready = NonNullable<FundAnalysis['analise']>;

export type PortfolioSection = 'credito' | 'fundos' | 'imoveis';

export const pct = (value: number, digits = 2): string => `${formatNumber(value, digits)}%`;

/** A cobertura em vezes ("7,50x"); sem a pagar, não há cobertura. */
export const coverageLabel = (value: number | null): string =>
  value === null ? '—' : `${formatNumber(value, 2)}x`;

/**
 * As seções específicas que a carteira tem. A que é o perfil da carteira vem primeiro; as outras,
 * se existirem, na ordem fixa crédito, fundos, imóveis.
 */
export function portfolioSections(analysis: Ready): PortfolioSection[] {
  const i = analysis.indicadores;
  const present: PortfolioSection[] = [];
  if (i.credito) present.push('credito');
  if (i.fundos) present.push('fundos');
  if (i.imoveis) present.push('imoveis');
  const primary = i.perfil_da_carteira.chave;
  const first: PortfolioSection | null =
    primary === 'credito' || primary === 'fundos' || primary === 'imoveis' ? primary : null;
  return first && present.includes(first)
    ? [first, ...present.filter((section) => section !== first)]
    : present;
}

const largestPosition = (analysis: Ready): Figure => {
  const top = analysis.indicadores.concentracao.maiores[0];
  return {
    label: 'Maior posição',
    value: top ? pct(top.pct_pl) : '—',
    context: top ? top.descricao : 'Sem posições',
  };
};

const immediateLiquidity = (analysis: Ready): Figure => {
  const l = analysis.indicadores.liquidez;
  return {
    label: 'Liquidez imediata',
    value: pct(l.imediata_pct_pl),
    context:
      l.cobertura === null
        ? `${formatCurrency(l.imediata)} · sem a pagar`
        : `${formatCurrency(l.imediata)} · cobre o a pagar ${coverageLabel(l.cobertura)}`,
  };
};

/** Os quatro números que abrem a Composição, escolhidos pelo perfil da carteira. */
export function analysisFigures(analysis: Ready): Figure[] {
  const c = analysis.composicao;
  const i = analysis.indicadores;
  const concentration = i.concentracao;
  const top5: Figure = {
    label: '5 maiores posições',
    value: pct(concentration.top5_pct_pl),
    context: `${formatNumber(concentration.numero_efetivo, 1)} ativos efetivos`,
  };

  switch (i.perfil_da_carteira.chave) {
    case 'credito': {
      const debtors = i.credito?.devedores;
      const hasDebtors = Boolean(debtors && debtors.quantidade > 0);
      return [
        {
          label: 'Crédito privado',
          value: pct(c.credito.pct_pl),
          context: `${formatCurrency(c.credito.exposicao)} do PL`,
        },
        {
          label: 'PDD estimada',
          value: c.credito.exposicao ? formatCurrency(c.credito.pdd_estimada) : '—',
          context: c.credito.exposicao
            ? `${pct(c.credito.pdd_pct_credito)} do crédito · ${pct(c.credito.provisionado_pct_credito)} com provisão`
            : 'Sem crédito na carteira',
        },
        hasDebtors && debtors
          ? {
              label: 'Maior devedor',
              value: pct(debtors.maior_pct_pl),
              context: `${formatNumber(debtors.quantidade)} devedores · 5 maiores ${pct(debtors.cinco_maiores_pct_pl)}`,
            }
          : {
              label: 'Maior emissor',
              value: c.emissores.quantidade ? pct(c.emissores.maior_pct_pl) : '—',
              context: `${formatNumber(c.emissores.quantidade)} emissores · 5 maiores ${pct(c.emissores.cinco_maiores_pct_pl)}`,
            },
        {
          label: 'Prazo médio',
          value:
            analysis.vencimentos.prazo_medio_dias === null
              ? '—'
              : `${formatNumber(analysis.vencimentos.prazo_medio_dias)} dias`,
          context: 'Ponderado pelo valor, só dos não vencidos',
        },
      ];
    }
    case 'fundos': {
      const f = i.fundos;
      return [
        {
          label: 'Fundos investidos',
          value: f ? pct(f.pct_pl) : '—',
          context: f ? `${formatNumber(f.quantidade)} fundos · ${formatCurrency(f.valor)}` : '—',
        },
        {
          label: 'Cotas listadas',
          value: f ? pct(f.listados_pct_fundos) : '—',
          context: f ? `${formatCurrency(f.listados_valor)} negociados em bolsa` : '—',
        },
        largestPosition(analysis),
        immediateLiquidity(analysis),
      ];
    }
    case 'imoveis': {
      const r = i.imoveis;
      const biggest = r?.por_empreendimento[0];
      return [
        {
          label: 'Imóveis',
          value: r ? pct(r.pct_pl) : '—',
          context: r ? `${formatNumber(r.unidades)} unidades · ${formatCurrency(r.valor)}` : '—',
        },
        {
          label: 'Área total',
          value: r && r.area_total > 0 ? `${formatNumber(r.area_total, 0)} m²` : '—',
          context: r && r.area_total > 0 ? 'Soma da área do cadastro' : 'Sem área no cadastro',
        },
        {
          label: 'Maior empreendimento',
          value: biggest ? pct(biggest.pct_pl) : '—',
          context: biggest ? biggest.rotulo : 'Sem imóveis',
        },
        immediateLiquidity(analysis),
      ];
    }
    case 'renda_variavel':
      return [
        {
          label: 'Renda variável',
          value: pct(i.perfil_da_carteira.pct_pl),
          context: 'Do PL da classe',
        },
        largestPosition(analysis),
        top5,
        {
          label: 'Exposição bruta',
          value: pct(c.derivativos.exposicao_bruta_pct_pl),
          context: 'Sem caixa e sem aluguel',
        },
      ];
    case 'liquidez':
      return [
        immediateLiquidity(analysis),
        {
          label: 'Caixa',
          value: formatCurrency(i.liquidez.caixa),
          context: 'Saldo da carteira',
        },
        {
          label: 'Títulos públicos',
          value: formatCurrency(i.liquidez.titulos_publicos),
          context: 'Posição comprada',
        },
        largestPosition(analysis),
      ];
    default:
      return [
        largestPosition(analysis),
        top5,
        immediateLiquidity(analysis),
        {
          label: 'Exposição bruta',
          value: pct(c.derivativos.exposicao_bruta_pct_pl),
          context: 'Sem caixa e sem aluguel',
        },
      ];
  }
}
