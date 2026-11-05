/**
 * O vocabulário do instrumento na tela, usado pelo Cadastro (instrumentos, emissores) e pela
 * Operação (ativos). Os valores são os da API (`/registration/instruments`); os rótulos são o
 * que a pessoa lê.
 */

export const CATEGORY_LABELS = {
  cri: 'CRI',
  cra: 'CRA',
  debenture: 'Debênture',
  ccb: 'CCB',
  cci: 'CCI',
  nota_comercial: 'Nota comercial',
  titulo_bancario: 'Título bancário',
  credito_outro: 'Outro crédito',
  titulo_publico: 'Título público',
  cota_fidc: 'Cota de FIDC',
  cota_fii: 'Cota de FII',
  cota_fundo: 'Cota de fundo',
  acao: 'Ação',
  participacao: 'Participação societária',
  opcao: 'Opção',
  derivativo: 'Derivativo',
  imovel: 'Imóvel',
  caixa: 'Caixa',
} as const;
export type InstrumentCategory = keyof typeof CATEGORY_LABELS;

export const MOLD_LABELS = {
  fluxo_programado: 'Fluxo programado',
  participacao_listada: 'Participação listada',
  cota_de_fundo: 'Cota de fundo',
  derivativo: 'Derivativo',
  ativo_real_e_privado: 'Ativo real e privado',
  caixa_e_financiamento: 'Caixa e financiamento',
} as const;
export type InstrumentMold = keyof typeof MOLD_LABELS;

export const IDENTIFIER_KIND_LABELS = {
  isin: 'ISIN',
  cetip: 'Código CETIP',
  ticker: 'Ticker',
  matricula: 'Matrícula',
  selic_vencimento: 'Tipo SELIC e vencimento',
  rotulo_fonte: 'Nome na fonte',
} as const;
export type IdentifierKind = keyof typeof IDENTIFIER_KIND_LABELS;

/** O rótulo de um valor que pode não estar no vocabulário (vem da API como texto). */
export const vocabularyLabel = (labels: Readonly<Record<string, string>>, value: string) =>
  labels[value] ?? value;
