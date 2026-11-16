/**
 * O que o Risco declara em vez de deduzir (pacote controle; decisões do usuário de 13/11/2026:
 * janela de 252 dias úteis da cota ajustada; stress por cenário cadastrado, sem nenhum de
 * fábrica). O "score" do sistema anterior não veio: era heurística sem metodologia nem dono.
 */
export const RISK_METHOD_VERSION = '1.0.0';

/** A janela das estatísticas de mercado, em dias úteis até a carteira da classe. */
export const WINDOW_BUSINESS_DAYS = 252;

/** Abaixo disto, as estatísticas não se calculam (o sistema anterior aceitava 5). */
export const MIN_OBSERVATIONS = 60;

/** O retorno entre duas cotas mais distantes que isto não é diário: fica de fora. */
export const MAX_GAP_BUSINESS_DAYS = 5;

/** Os quantis do VaR paramétrico (normal), sem média, como no sistema anterior. */
export const Z_95 = 1.645;
export const Z_99 = 2.326;

/** As categorias do cadastro de instrumentos: é sobre elas que um cenário aplica o choque. */
export const STRESS_CATEGORIES = [
  'cri',
  'cra',
  'debenture',
  'ccb',
  'cci',
  'nota_comercial',
  'titulo_bancario',
  'credito_outro',
  'titulo_publico',
  'cota_fidc',
  'cota_fii',
  'cota_fundo',
  'acao',
  'participacao',
  'opcao',
  'derivativo',
  'imovel',
  'caixa',
] as const;
export type StressCategory = (typeof STRESS_CATEGORIES)[number];

export const STRESS_CATEGORY_LABELS: Record<StressCategory, string> = {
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
  cota_fundo: 'Cota de outro fundo',
  acao: 'Ação',
  participacao: 'Participação societária',
  opcao: 'Opção',
  derivativo: 'Derivativo',
  imovel: 'Imóvel',
  caixa: 'Caixa',
};

/** A categoria pelo bloco do arquivo, quando a linha não tem cadastro. */
export const BLOCK_CATEGORIES: Record<string, StressCategory> = {
  titprivado: 'credito_outro',
  titpublico: 'titulo_publico',
  cotas: 'cota_fundo',
  acoes: 'acao',
  opcoesacoes: 'opcao',
  imoveis: 'imovel',
  caixa: 'caixa',
};

export const DESK_LABELS: Record<string, string> = {
  credito: 'Crédito privado',
  'real-estate': 'Real estate',
  'renda-fixa': 'Renda fixa e caixa',
  'renda-variavel': 'Renda variável e fundos',
  derivativos: 'Derivativos',
  sem_mesa: 'Sem mesa',
};
