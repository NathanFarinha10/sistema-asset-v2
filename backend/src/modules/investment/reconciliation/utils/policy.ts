/**
 * A política da reconciliação (pacote reconciliacao; ADR 0008): as tolerâncias e os catálogos,
 * versionados e gravados em cada execução. As tolerâncias são o ponto de partida do pacote
 * (decisão pendente 1: ainda não têm dono de negócio); a da cota é a do livro (1 pb, decisão do
 * usuário de 05/11/2026).
 */

export const RECONCILIATION_METHOD_VERSION = '1.0.0';

export interface ReconciliationPolicy {
  /** Quantidade: diferença relativa à posição do administrador. */
  quantityRelative: number;
  /** Preço unitário: diferença relativa ao preço do administrador. */
  priceRelative: number;
  /** Valores (caixa, a receber, a pagar, PL): o maior entre o piso em reais e a fração. */
  amountFloor: number;
  amountRelative: number;
  /** Cota: em pontos-base. */
  quotaBps: number;
  /**
   * Investigação entre duas carteiras do administrador: a variação do PL que não é preço nem
   * cotista vira alerta acima desta fração do PL.
   */
  unexplainedRelative: number;
  /** Variação de preço, com a quantidade parada, que merece conferência. */
  priceJumpRelative: number;
  /**
   * Troca de código: até quanto o preço pode diferir entre a linha que sai e a que entra, do
   * mesmo emissor, para a tela sugerir que são o mesmo papel (a troca costuma vir junto de uma
   * mudança de critério de marcação: RECD11 no DAMA, de 6,69 para 5,25).
   */
  codeSwapPriceRelative: number;
  /** Nomes que são giro de caixa: aplicação e resgate não são negócio a investigar. */
  cashLikeNames: string[];
}

export const RECONCILIATION_POLICY: ReconciliationPolicy = {
  quantityRelative: 1e-6,
  priceRelative: 1e-4,
  amountFloor: 1,
  amountRelative: 0.0005,
  quotaBps: 1,
  unexplainedRelative: 0.001,
  priceJumpRelative: 0.1,
  codeSwapPriceRelative: 0.25,
  cashLikeNames: ['tesouro selic', 'compromissada', 'warren cash', 'fundo de caixa'],
};

export const BREAK_KINDS = [
  'arquivo_inconsistente',
  'linha_sem_instrumento',
  'ativo_so_no_administrador',
  'ativo_so_no_livro',
  'quantidade_divergente',
  'preco_divergente',
  'caixa_divergente',
  'a_receber_divergente',
  'a_pagar_divergente',
  'cotas_divergentes',
  'pl_divergente',
  'cota_divergente',
] as const;
export type BreakKind = (typeof BREAK_KINDS)[number];

export const BREAK_KIND_LABELS: Record<BreakKind, string> = {
  arquivo_inconsistente: 'Arquivo do administrador não fecha consigo mesmo',
  linha_sem_instrumento: 'Linha do administrador sem instrumento no cadastro',
  ativo_so_no_administrador: 'Ativo só no administrador',
  ativo_so_no_livro: 'Ativo só no livro',
  quantidade_divergente: 'Quantidade divergente',
  preco_divergente: 'Preço divergente',
  caixa_divergente: 'Caixa divergente',
  a_receber_divergente: 'A receber divergente',
  a_pagar_divergente: 'A pagar divergente',
  cotas_divergentes: 'Cotas emitidas divergentes',
  pl_divergente: 'Patrimônio líquido divergente',
  cota_divergente: 'Cota divergente',
};

export type BreakUnit = 'quantidade' | 'preco' | 'valor' | 'cota';

/** As causas que uma pessoa aponta. A causa nunca é deduzida: a tela só sugere. */
export const BREAK_CAUSES = [
  'boleta_faltando',
  'boleta_errada',
  'evento_nao_lancado',
  'liquidacao_em_transito',
  'provisao',
  'preco_do_administrador',
  'preco_da_casa',
  'cadastro',
  'troca_de_fonte',
  'desenho_do_arquivo',
  'erro_do_administrador',
  'arredondamento',
  'outra',
] as const;
export type BreakCause = (typeof BREAK_CAUSES)[number];

export const BREAK_CAUSE_LABELS: Record<BreakCause, string> = {
  boleta_faltando: 'Falta boleta no livro',
  boleta_errada: 'Boleta lançada com erro',
  evento_nao_lancado: 'Evento não lançado (juros, amortização, rendimento)',
  liquidacao_em_transito: 'Liquidação em trânsito',
  provisao: 'Provisão ou despesa não lançada',
  preco_do_administrador: 'Preço do administrador',
  preco_da_casa: 'Preço da casa',
  cadastro: 'Cadastro (instrumento ou correspondência de código)',
  troca_de_fonte: 'Troca de fonte da carteira',
  desenho_do_arquivo: 'Desenho do arquivo do administrador',
  erro_do_administrador: 'Erro do administrador',
  arredondamento: 'Arredondamento',
  outra: 'Outra',
};

export const BREAK_STATUSES = ['aberta', 'resolvida', 'justificada'] as const;
export type BreakStatus = (typeof BREAK_STATUSES)[number];

/** A folga de um valor em reais: o piso, ou a fração do valor de referência. */
export function amountTolerance(policy: ReconciliationPolicy, reference: number): number {
  return Math.max(policy.amountFloor, Math.abs(reference) * policy.amountRelative);
}
