/**
 * Os segmentos em que a carteira é lida pelo enquadramento e pelo pré-trade, e as duas tabelas
 * que levam uma linha a um segmento. Declaradas, não deduzidas: o bloco do XML diz o segmento,
 * e a categoria do cadastro diz o segmento de um ativo que tem cadastro. Promovido a `shared/`
 * porque a esteira e o enquadramento leem a mesma tabela e um módulo não importa o outro.
 */
export const SEGMENTS = [
  'credito_privado',
  'titulos_publicos',
  'fundos',
  'renda_variavel',
  'imoveis',
  'caixa',
] as const;
export type Segment = (typeof SEGMENTS)[number];

export const SEGMENT_LABELS: Record<Segment, string> = {
  credito_privado: 'Crédito privado',
  titulos_publicos: 'Títulos públicos',
  fundos: 'Fundos',
  renda_variavel: 'Renda variável',
  imoveis: 'Imóveis',
  caixa: 'Caixa',
};

/** O segmento de cada bloco do leiaute ANBIMA. */
export const BLOCK_SEGMENTS: Record<string, Segment> = {
  titprivado: 'credito_privado',
  titpublico: 'titulos_publicos',
  cotas: 'fundos',
  acoes: 'renda_variavel',
  opcoesacoes: 'renda_variavel',
  imoveis: 'imoveis',
  caixa: 'caixa',
};

/**
 * O segmento de cada categoria do cadastro. A cota de FIDC fica em "fundos", como no sistema
 * anterior: a marca de crédito privado da operação é que decide a análise.
 */
export const CATEGORY_SEGMENTS: Record<string, Segment> = {
  cri: 'credito_privado',
  cra: 'credito_privado',
  debenture: 'credito_privado',
  ccb: 'credito_privado',
  cci: 'credito_privado',
  nota_comercial: 'credito_privado',
  titulo_bancario: 'credito_privado',
  credito_outro: 'credito_privado',
  titulo_publico: 'titulos_publicos',
  cota_fidc: 'fundos',
  cota_fii: 'fundos',
  cota_fundo: 'fundos',
  acao: 'renda_variavel',
  participacao: 'renda_variavel',
  opcao: 'renda_variavel',
  derivativo: 'renda_variavel',
  imovel: 'imoveis',
  caixa: 'caixa',
};
