/**
 * As séries de mercado da plataforma (pacote dashboard-geral, fase B; decisão do usuário de
 * 09/11/2026: só as brasileiras, sem chave de API). Vem do catálogo `MARKET_CATALOG` do sistema
 * anterior, sem as fontes estrangeiras, com a Selic meta e o euro da PTAX.
 */

export const MARKET_ENGINE_VERSION = '1.0.0';

export const SERIES_KINDS = ['taxa_diaria', 'inflacao_mensal', 'indice_nivel'] as const;
export type SeriesKind = (typeof SERIES_KINDS)[number];

export type SeriesCategory = 'juros' | 'inflacao' | 'cambio' | 'imobiliario';

export interface SeriesSpec {
  code: string;
  name: string;
  kind: SeriesKind;
  source: 'bcb';
  /** O número da série no SGS do BCB. */
  providerCode: string;
  unit: string;
  category: SeriesCategory;
}

export const MARKET_SERIES: SeriesSpec[] = [
  {
    code: 'CDI',
    name: 'CDI',
    kind: 'taxa_diaria',
    source: 'bcb',
    providerCode: '12',
    unit: '% a.d.',
    category: 'juros',
  },
  {
    code: 'SELIC',
    name: 'Selic diária',
    kind: 'taxa_diaria',
    source: 'bcb',
    providerCode: '11',
    unit: '% a.d.',
    category: 'juros',
  },
  {
    code: 'SELIC_META',
    name: 'Selic meta (Copom)',
    kind: 'indice_nivel',
    source: 'bcb',
    providerCode: '432',
    unit: '% a.a.',
    category: 'juros',
  },
  {
    code: 'IPCA',
    name: 'IPCA',
    kind: 'inflacao_mensal',
    source: 'bcb',
    providerCode: '433',
    unit: '% mês',
    category: 'inflacao',
  },
  {
    code: 'IGPM',
    name: 'IGP-M',
    kind: 'inflacao_mensal',
    source: 'bcb',
    providerCode: '189',
    unit: '% mês',
    category: 'inflacao',
  },
  {
    code: 'INCC',
    name: 'INCC (custo da construção)',
    kind: 'inflacao_mensal',
    source: 'bcb',
    providerCode: '192',
    unit: '% mês',
    category: 'imobiliario',
  },
  {
    code: 'USD',
    name: 'Dólar (PTAX venda)',
    kind: 'indice_nivel',
    source: 'bcb',
    providerCode: '1',
    unit: 'R$/US$',
    category: 'cambio',
  },
  {
    code: 'EUR',
    name: 'Euro (PTAX venda)',
    kind: 'indice_nivel',
    source: 'bcb',
    providerCode: '21619',
    unit: 'R$/€',
    category: 'cambio',
  },
];

/** Os indicadores do Focus guardados (mediana anual, `baseCalculo eq 0`). */
export const FOCUS_INDICATORS = ['IPCA', 'Selic', 'PIB Total', 'Câmbio', 'IGP-M'] as const;

export const FOCUS_UNITS: Record<(typeof FOCUS_INDICATORS)[number], string> = {
  IPCA: '% no ano',
  Selic: '% a.a. (fim do ano)',
  'PIB Total': '% no ano',
  Câmbio: 'R$/US$ (fim do ano)',
  'IGP-M': '% no ano',
};

/** De onde a coleta começa quando a série está vazia. */
export const BACKFILL_FROM = '2021-01-01';
