/**
 * A classificação de investimento (ADR 0012, fase 2). Os eixos são fixos (o código os
 * interpreta); os valores de cada eixo são dado, editado em Cadastro › Classificações.
 * "Classe de ativo" é sempre por extenso: "classe" sozinha é a classe do fundo.
 */

export const TAXONOMY_AXES = [
  { id: 'classe_de_ativo', label: 'Classe de ativo', tree: true },
  { id: 'estrategia', label: 'Estratégia', tree: false },
  { id: 'listagem', label: 'Listagem', tree: false },
  { id: 'indexador', label: 'Indexador', tree: false },
  { id: 'setor', label: 'Setor', tree: false },
  { id: 'regiao', label: 'Região e moeda', tree: false },
] as const;
export type TaxonomyAxis = (typeof TAXONOMY_AXES)[number]['id'];
export const TAXONOMY_AXIS_IDS = TAXONOMY_AXES.map((a) => a.id) as [
  TaxonomyAxis,
  ...TaxonomyAxis[],
];

export interface SeedNode {
  code: string;
  name: string;
  children?: { code: string; name: string }[];
}

/** A carga inicial, inspirada nas classes da BlackRock na escala da Highpar. */
export const INITIAL_TAXONOMY: Record<TaxonomyAxis, SeedNode[]> = {
  classe_de_ativo: [
    {
      code: 'renda-fixa',
      name: 'Renda fixa',
      children: [
        { code: 'titulos-publicos', name: 'Títulos públicos' },
        { code: 'credito-bancario', name: 'Crédito bancário' },
        { code: 'compromissadas', name: 'Compromissadas' },
      ],
    },
    {
      code: 'credito-privado',
      name: 'Crédito privado',
      children: [
        { code: 'credito-estruturado', name: 'Crédito estruturado' },
        { code: 'credito-corporativo', name: 'Crédito corporativo' },
        { code: 'outros-creditos', name: 'Outros créditos' },
      ],
    },
    {
      code: 'acoes',
      name: 'Ações',
      children: [{ code: 'acoes-listadas', name: 'Ações listadas' }],
    },
    {
      code: 'ativos-reais',
      name: 'Ativos reais',
      children: [
        { code: 'fundos-imobiliarios', name: 'Fundos imobiliários' },
        { code: 'imoveis', name: 'Imóveis' },
        { code: 'desenvolvimento-imobiliario', name: 'Desenvolvimento imobiliário' },
        { code: 'agro', name: 'Agro' },
        { code: 'infraestrutura', name: 'Infraestrutura' },
      ],
    },
    {
      code: 'private-equity',
      name: 'Private equity',
      children: [{ code: 'participacoes', name: 'Participações' }],
    },
    {
      code: 'multiestrategia',
      name: 'Multiestratégia',
      children: [
        { code: 'fundos-multimercado', name: 'Fundos multimercado' },
        { code: 'fundos-de-fundos', name: 'Fundos de fundos' },
      ],
    },
    {
      code: 'caixa-e-liquidez',
      name: 'Caixa e liquidez',
      children: [
        { code: 'caixa', name: 'Caixa' },
        { code: 'fundos-de-liquidez', name: 'Fundos de liquidez' },
      ],
    },
    {
      code: 'derivativos',
      name: 'Derivativos',
      children: [
        { code: 'opcoes', name: 'Opções' },
        { code: 'futuros-e-swaps', name: 'Futuros e swaps' },
      ],
    },
  ],
  estrategia: [
    { code: 'renda', name: 'Renda' },
    { code: 'ganho-de-capital', name: 'Ganho de capital' },
    { code: 'hedge', name: 'Hedge' },
    { code: 'liquidez', name: 'Liquidez' },
  ],
  listagem: [
    { code: 'listado', name: 'Listado' },
    { code: 'privado', name: 'Privado' },
  ],
  indexador: [
    { code: 'cdi', name: 'CDI' },
    { code: 'ipca', name: 'IPCA' },
    { code: 'igp-m', name: 'IGP-M' },
    { code: 'prefixado', name: 'Prefixado' },
    { code: 'sem-indexador', name: 'Sem indexador' },
  ],
  setor: [
    { code: 'imobiliario-residencial', name: 'Imobiliário residencial' },
    { code: 'imobiliario-corporativo', name: 'Imobiliário corporativo' },
    { code: 'logistica', name: 'Logística' },
    { code: 'varejo', name: 'Varejo' },
    { code: 'agronegocio', name: 'Agronegócio' },
    { code: 'financeiro', name: 'Financeiro' },
    { code: 'infraestrutura-e-energia', name: 'Infraestrutura e energia' },
    { code: 'diversificado', name: 'Diversificado' },
  ],
  regiao: [
    { code: 'brasil-reais', name: 'Brasil, em reais' },
    { code: 'exterior', name: 'Exterior' },
  ],
};

/**
 * A subclasse padrão de cada categoria de instrumento. A participação vai para
 * desenvolvimento imobiliário porque as do grupo são SPEs de real estate; o ativo que fugir
 * disso ganha exceção.
 */
export const INITIAL_CATEGORY_DEFAULTS: Record<string, string> = {
  cri: 'credito-estruturado',
  cra: 'credito-estruturado',
  cci: 'credito-estruturado',
  cota_fidc: 'credito-estruturado',
  debenture: 'credito-corporativo',
  nota_comercial: 'credito-corporativo',
  ccb: 'credito-corporativo',
  credito_outro: 'outros-creditos',
  titulo_bancario: 'credito-bancario',
  titulo_publico: 'titulos-publicos',
  acao: 'acoes-listadas',
  cota_fii: 'fundos-imobiliarios',
  imovel: 'imoveis',
  participacao: 'desenvolvimento-imobiliario',
  cota_fundo: 'fundos-de-fundos',
  caixa: 'caixa',
  opcao: 'opcoes',
  derivativo: 'futuros-e-swaps',
};

/**
 * A mesa padrão de cada classe de ativo (pelo slug da mesa), reproduzindo a distribuição de
 * antes da fase 2. Private equity fica sem regra até existir a mesa.
 */
export const INITIAL_DESK_RULES: Record<string, string> = {
  'renda-fixa': 'renda-fixa',
  'credito-privado': 'credito',
  acoes: 'renda-variavel',
  'ativos-reais': 'real-estate',
  multiestrategia: 'renda-variavel',
  'caixa-e-liquidez': 'renda-fixa',
  derivativos: 'derivativos',
};
