import { describe, expect, it } from 'vitest';

import type { FundAnalysis } from '../../schemas/funds.schemas';
import { analysisFigures, coverageLabel, portfolioSections } from '../../utils/analysisView';

type Ready = NonNullable<FundAnalysis['analise']>;

const bucket = (chave: string, valor: number, pctPl: number) => ({
  chave,
  rotulo: chave,
  valor,
  pct_pl: pctPl,
  quantidade: 1,
});

/** Uma análise mínima; cada teste muda só o que importa. */
function analysis(over: {
  chave: string;
  pctPl?: number;
  credito?: Ready['indicadores']['credito'];
  fundos?: Ready['indicadores']['fundos'];
  imoveis?: Ready['indicadores']['imoveis'];
}): Ready {
  return {
    versao: '1.1.0',
    linhas: 3,
    composicao: {
      perfil: 'OUTRO',
      credito: {
        exposicao: 1_000_000,
        pct_pl: 10,
        pdd_estimada: 20_000,
        pdd_pct_credito: 2,
        provisionado: 500_000,
        provisionado_pct_credito: 50,
        maiores_pdd: [],
      },
      emissores: { quantidade: 2, maior_pct_pl: 6, cinco_maiores_pct_pl: 9, maiores: [] },
      por_segmento: [],
      por_indexador: [],
      derivativos: {
        tem: false,
        exposicao_bruta: 0,
        exposicao_bruta_pct_pl: 95,
        exposicao_liquida: 0,
        vendido: 0,
        vendido_pct_pl: 0,
        vendidas: 0,
        opcoes: [],
        aluguel: [],
        aluguel_total: 0,
        aluguel_pct_pl: 0,
      },
      lacunas: { credito_sem_pdd_no_arquivo: false, credito_sem_emissor: 0 },
    },
    indicadores: {
      perfil_da_carteira: { chave: over.chave, pct_pl: over.pctPl ?? 80 },
      concentracao: {
        top1_pct_pl: 40,
        top5_pct_pl: 90,
        top10_pct_pl: 90,
        hhi: 0.36,
        numero_efetivo: 2.8,
        maiores: [
          {
            descricao: 'ARRI11',
            codigo: 'ARRI11',
            tipo: 'Cotas de fundos',
            valor: 4_000_000,
            pct_pl: 40,
          },
        ],
      },
      liquidez: {
        caixa: 1_000_000,
        titulos_publicos: 0,
        listados: 6_000_000,
        imediata: 7_000_000,
        imediata_pct_pl: 70,
        a_pagar: 1_000_000,
        a_receber: 0,
        cobertura: 7,
      },
      por_tipo: [bucket('Cotas de fundos', 9_000_000, 90)],
      fundos: over.fundos ?? null,
      credito: over.credito ?? null,
      imoveis: over.imoveis ?? null,
    },
    vencimentos: {
      faixas: [],
      sem_vencimento: 0,
      vencido: 0,
      prazo_medio_dias: 1640,
      taxas: { manchete: null, base: 0, familias: [], fora_da_media: [] },
      proximos: [],
      fluxo: [],
      a_receber: 0,
      a_pagar: 0,
    },
  };
}

const funds = {
  quantidade: 3,
  valor: 9_000_000,
  pct_pl: 90,
  listados_valor: 6_000_000,
  listados_pct_fundos: 66.67,
  nao_listados_valor: 3_000_000,
  posicoes: [],
  por_gestor: [],
  por_segmento: [],
  sem_gestor: 3,
};

const credit = (debtors: number) => ({
  devedores: {
    quantidade: debtors,
    maior_pct_pl: 30,
    cinco_maiores_pct_pl: 55,
    maiores: [],
    sem_devedor: { quantidade: 0, valor: 0 },
  },
  por_rating: [],
});

const properties = {
  unidades: 26,
  valor: 30_000_000,
  pct_pl: 60,
  area_total: 2_100,
  por_empreendimento: [
    {
      chave: 'Bella',
      rotulo: 'Bella',
      valor: 30_000_000,
      pct_pl: 60,
      unidades: 26,
      area: 2_100,
      cidades: ['Itumbiara'],
    },
  ],
  por_tipo: [],
};

describe('indicadores que abrem a Análise', () => {
  it('a carteira de fundos abre com os fundos investidos e a liquidez, e não com o crédito', () => {
    const labels = analysisFigures(analysis({ chave: 'fundos', fundos: funds })).map(
      (f) => f.label
    );
    expect(labels).toEqual([
      'Fundos investidos',
      'Cotas listadas',
      'Maior posição',
      'Liquidez imediata',
    ]);
  });

  it('a carteira de crédito abre com PDD e o maior devedor; sem devedor no cadastro, com o emissor', () => {
    const withDebtors = analysisFigures(analysis({ chave: 'credito', credito: credit(4) }));
    expect(withDebtors.map((f) => f.label)).toEqual([
      'Crédito privado',
      'PDD estimada',
      'Maior devedor',
      'Prazo médio',
    ]);
    const without = analysisFigures(analysis({ chave: 'credito', credito: credit(0) }));
    expect(without[2].label).toBe('Maior emissor');
  });

  it('a carteira de imóveis abre com unidades, área e o maior empreendimento', () => {
    const figures = analysisFigures(analysis({ chave: 'imoveis', imoveis: properties }));
    expect(figures.map((f) => f.label)).toEqual([
      'Imóveis',
      'Área total',
      'Maior empreendimento',
      'Liquidez imediata',
    ]);
    expect(figures[1].value).toBe('2.100 m²');
  });

  it('a carteira mista abre com a concentração e a liquidez', () => {
    const labels = analysisFigures(analysis({ chave: 'misto' })).map((f) => f.label);
    expect(labels).toEqual([
      'Maior posição',
      '5 maiores posições',
      'Liquidez imediata',
      'Exposição bruta',
    ]);
  });

  it('a liquidez diz quando não há a pagar para cobrir', () => {
    const base = analysis({ chave: 'liquidez' });
    const semPassivo = {
      ...base,
      indicadores: {
        ...base.indicadores,
        liquidez: { ...base.indicadores.liquidez, a_pagar: 0, cobertura: null },
      },
    };
    expect(analysisFigures(semPassivo)[0].context).toContain('sem a pagar');
    expect(coverageLabel(null)).toBe('—');
    expect(coverageLabel(7.5)).toBe('7,50x');
  });
});

describe('seções do perfil da carteira', () => {
  it('só as seções que a carteira tem, com a do perfil primeiro', () => {
    expect(portfolioSections(analysis({ chave: 'fundos', fundos: funds }))).toEqual(['fundos']);
    expect(
      portfolioSections(
        analysis({ chave: 'imoveis', fundos: funds, credito: credit(1), imoveis: properties })
      )
    ).toEqual(['imoveis', 'credito', 'fundos']);
  });

  it('carteira mista segue a ordem crédito, fundos, imóveis', () => {
    expect(
      portfolioSections(
        analysis({ chave: 'misto', fundos: funds, imoveis: properties, credito: credit(0) })
      )
    ).toEqual(['credito', 'fundos', 'imoveis']);
  });

  it('carteira sem crédito, fundos nem imóveis não tem seção específica', () => {
    expect(portfolioSections(analysis({ chave: 'renda_variavel' }))).toEqual([]);
  });
});
