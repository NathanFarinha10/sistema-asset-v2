/**
 * O que a Liquidez declara em vez de deduzir (pacote controle; decisões do usuário de
 * 13/11/2026: uma escada só, a curva por ativo; a fila de resgates entra; o fundo sem condomínio
 * ou sem prazos não é tratado como fechado, abre pendência).
 */
export const LIQUIDITY_METHOD_VERSION = '1.1.0';

/** Teto da curva, em dias corridos: o que não vira caixa até aqui é ilíquido. */
export const HORIZON_DAYS = 360;

/** Prazo assumido para a cota sem giro nem prazo de resgate (regra 15 do pacote). */
export const DEFAULT_FUND_DAYS = 30;

/** O motor sem limite de participação: todo o giro diário. */
export const PARTICIPATION_PCT = 100;

/**
 * Quanto do giro diário a Liquidez considera que o fundo captura sem mexer no preço: é impossível
 * negociar todo o giro. A pessoa troca o percentual ao avaliar (decisão do usuário de
 * 12/12/2026).
 */
export const DEFAULT_PARTICIPATION_PCT = 20;

/** O resgate simulado, em % do PL (regra 4: o exigido é o maior entre a fila e este stress). */
export const STRESS_REDEMPTION_PCT = 20;

/** Os degraus lidos da curva, em dias corridos. */
export const STEPS = [0, 1, 5, 30, 90, 360] as const;

export const QUEUE_ORIGIN = 'liquidez';

/** Prazo da pendência de cadastro, em dias úteis. */
export const DUE_BUSINESS_DAYS = 5;

/** Como cada natureza de ativo vira caixa. */
export const LIQUIDITY_KINDS = [
  'caixa',
  'compromissada',
  'titulo_publico',
  'renda_fixa',
  'cota',
  'acao',
  'opcao',
  'derivativo',
  'participacao',
  'imovel',
  'desconhecido',
] as const;
export type LiquidityKind = (typeof LIQUIDITY_KINDS)[number];

export const LIQUIDITY_KIND_LABELS: Record<LiquidityKind, string> = {
  caixa: 'Caixa',
  compromissada: 'Compromissada',
  titulo_publico: 'Título público',
  renda_fixa: 'Renda fixa',
  cota: 'Cota de fundo',
  acao: 'Ação',
  opcao: 'Opção',
  derivativo: 'Derivativo',
  participacao: 'Participação societária',
  imovel: 'Imóvel',
  desconhecido: 'Sem classificação',
};

/** A natureza pela categoria do cadastro. */
export const CATEGORY_KINDS: Record<string, LiquidityKind> = {
  caixa: 'caixa',
  titulo_publico: 'titulo_publico',
  cri: 'renda_fixa',
  cra: 'renda_fixa',
  debenture: 'renda_fixa',
  ccb: 'renda_fixa',
  cci: 'renda_fixa',
  nota_comercial: 'renda_fixa',
  titulo_bancario: 'renda_fixa',
  credito_outro: 'renda_fixa',
  cota_fii: 'cota',
  cota_fidc: 'cota',
  cota_fundo: 'cota',
  acao: 'acao',
  opcao: 'opcao',
  derivativo: 'derivativo',
  participacao: 'participacao',
  imovel: 'imovel',
};

/** A natureza pelo bloco do arquivo, quando a linha não tem cadastro. */
export const BLOCK_KINDS: Record<string, LiquidityKind> = {
  caixa: 'caixa',
  titpublico: 'titulo_publico',
  titprivado: 'renda_fixa',
  cotas: 'cota',
  acoes: 'acao',
  opcoesacoes: 'opcao',
  imoveis: 'imovel',
};

/** Por que o ativo vira caixa naquele dia. */
export const CONVERSION_RULES = [
  'imediato',
  'd1',
  'd2',
  'vencimento',
  'giro',
  'prazo_de_resgate',
  'prazo_padrao',
  'iliquido',
] as const;
export type ConversionRule = (typeof CONVERSION_RULES)[number];

export const CONVERSION_RULE_LABELS: Record<ConversionRule, string> = {
  imediato: 'Já é caixa',
  d1: 'Vende em D+1',
  d2: 'Vende em D+2',
  vencimento: 'No vencimento',
  giro: 'Pelo giro diário',
  prazo_de_resgate: 'Pelo prazo de resgate',
  prazo_padrao: 'Prazo padrão de 30 dias (sem giro nem prazo no cadastro)',
  iliquido: 'Ilíquido no horizonte',
};

export const REDEMPTION_KINDS = ['resgate', 'entrada'] as const;
export type RedemptionKind = (typeof REDEMPTION_KINDS)[number];
export const REDEMPTION_KIND_LABELS: Record<RedemptionKind, string> = {
  resgate: 'Resgate',
  entrada: 'Entrada (plano de ação)',
};

export const REDEMPTION_STATUSES = ['previsto', 'liquidado', 'cancelado'] as const;
export type RedemptionStatus = (typeof REDEMPTION_STATUSES)[number];
export const REDEMPTION_STATUS_LABELS: Record<RedemptionStatus, string> = {
  previsto: 'Previsto',
  liquidado: 'Liquidado',
  cancelado: 'Cancelado',
};

export const PRESSURE_REASONS = [
  'cobertura_insuficiente',
  'ruptura_do_caixa',
  'abaixo_da_politica',
] as const;
export type PressureReason = (typeof PRESSURE_REASONS)[number];
export const PRESSURE_REASON_LABELS: Record<PressureReason, string> = {
  cobertura_insuficiente: 'O liquidável no prazo de resgate não cobre o resgate exigido',
  ruptura_do_caixa: 'A fila de resgates leva o caixa abaixo de zero',
  abaixo_da_politica: 'O pior saldo do caixa fica abaixo do mínimo da política',
};
