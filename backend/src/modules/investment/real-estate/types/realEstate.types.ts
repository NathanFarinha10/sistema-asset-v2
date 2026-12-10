/** Vocabulário do ciclo comercial dos imóveis (pacote real-estate-assets). */

export const REAL_ESTATE_EVENT_KINDS = [
  'proposta_criada',
  'proposta_etapa',
  'proposta_recusada',
  'venda',
  'bloqueio',
  'desbloqueio',
  'anotacao',
  'lancamento',
  'estorno',
] as const;
export type RealEstateEventKind = (typeof REAL_ESTATE_EVENT_KINDS)[number];

export const REAL_ESTATE_EVENT_LABELS: Record<RealEstateEventKind, string> = {
  proposta_criada: 'Proposta recebida',
  proposta_etapa: 'Proposta avançou',
  proposta_recusada: 'Proposta recusada',
  venda: 'Venda',
  bloqueio: 'Bloqueio',
  desbloqueio: 'Desbloqueio',
  anotacao: 'Anotação',
  lancamento: 'Lançamento',
  estorno: 'Estorno',
};

/** As etapas da proposta, na ordem. `recusada` fica fora da sequência. */
export const PROPOSAL_STAGES = [
  'recebida',
  'em_analise',
  'aprovada',
  'contrato_assinado',
  'vendida',
] as const;
export type ProposalStage = (typeof PROPOSAL_STAGES)[number];
export type ProposalStatus = ProposalStage | 'recusada';

export const PROPOSAL_STAGE_LABELS: Record<ProposalStatus, string> = {
  recebida: 'Proposta recebida',
  em_analise: 'Em análise',
  aprovada: 'Aprovada',
  contrato_assinado: 'Contrato assinado',
  vendida: 'Vendida',
  recusada: 'Recusada',
};

/** O estado comercial do imóvel: deriva dos fatos e da carteira, nunca é digitado. */
export const COMMERCIAL_STATES = [
  'vendido',
  'bloqueado',
  'em_negociacao',
  'disponivel',
  'fora_da_carteira',
  'sem_carteira',
] as const;
export type CommercialState = (typeof COMMERCIAL_STATES)[number];

export const COMMERCIAL_STATE_LABELS: Record<CommercialState, string> = {
  vendido: 'Vendido',
  bloqueado: 'Bloqueado',
  em_negociacao: 'Em negociação',
  disponivel: 'Em carteira, à venda',
  fora_da_carteira: 'Fora da carteira',
  sem_carteira: 'Sem carteira',
};
