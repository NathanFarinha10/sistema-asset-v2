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
  'locacao',
  'fim_locacao',
  'parcela',
  'premissas',
  'despesa_recorrente',
  'debito',
  'debito_situacao',
  'demanda_judicial',
  'demanda_situacao',
  'estado_manual',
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
  locacao: 'Locação',
  fim_locacao: 'Fim da locação',
  parcela: 'Parcela a receber',
  premissas: 'Premissas financeiras',
  despesa_recorrente: 'Despesa recorrente',
  debito: 'Débito',
  debito_situacao: 'Situação do débito',
  demanda_judicial: 'Demanda judicial',
  demanda_situacao: 'Situação da demanda',
  estado_manual: 'Status definido manualmente',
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

/**
 * O estado comercial do imóvel: deriva dos fatos e da carteira, nunca é digitado. `vendido` vem do
 * fato de venda ou da saída da carteira (12/12/2026); `alugado`, do fato de locação em vigor.
 */
export const COMMERCIAL_STATES = [
  'vendido',
  'alugado',
  'bloqueado',
  'em_negociacao',
  'disponivel',
  'sem_carteira',
] as const;
export type CommercialState = (typeof COMMERCIAL_STATES)[number];

export const COMMERCIAL_STATE_LABELS: Record<CommercialState, string> = {
  vendido: 'Vendido',
  alugado: 'Alugado',
  bloqueado: 'Bloqueado',
  em_negociacao: 'Em negociação',
  disponivel: 'Disponível',
  sem_carteira: 'Sem carteira',
};

/** De onde vem o estado `vendido`: o fato registrado ou o que a carteira conta. */
export type SoldBy = 'venda_registrada' | 'saida_da_carteira';

/**
 * Os status que se definem à mão. Bloqueado tem o seu fluxo (Bloquear e Desbloquear, com a
 * justificativa) e sem carteira é o que a carteira conta; nenhum dos dois se escolhe aqui.
 */
export const MANUAL_STATES = ['disponivel', 'em_negociacao', 'alugado', 'vendido'] as const;
export type ManualState = (typeof MANUAL_STATES)[number];

/** Quantas vezes por ano cada periodicidade cai: é o que põe as despesas na régua mensal. */
export const PERIODICITIES = ['mensal', 'bimestral', 'trimestral', 'semestral', 'anual'] as const;
export type Periodicity = (typeof PERIODICITIES)[number];
export const PERIODICITY_PER_YEAR: Record<Periodicity, number> = {
  mensal: 12,
  bimestral: 6,
  trimestral: 4,
  semestral: 2,
  anual: 1,
};

export const DEBT_SITUATIONS = [
  'em_aberto',
  'parcelado',
  'em_negociacao',
  'judicial',
  'quitado',
] as const;
export type DebtSituation = (typeof DEBT_SITUATIONS)[number];

/** O tipo da anotação na linha do tempo (os eventos manuais do sistema anterior). */
export const NOTE_KINDS = [
  'juridico',
  'obra',
  'comercial',
  'financeiro',
  'documental',
  'vistoria',
  'outro',
] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];

/** Tipos de demanda judicial que pesam sobre o imóvel. */
export const LAWSUIT_KINDS = [
  'execucao',
  'cobranca',
  'despejo',
  'reintegracao_de_posse',
  'adjudicacao',
  'embargos',
  'recurso',
  'processo',
  'outro',
] as const;
export type LawsuitKind = (typeof LAWSUIT_KINDS)[number];

/** O lado do fundo na demanda. */
export const LAWSUIT_ROLES = ['autor', 'reu', 'terceiro'] as const;
export type LawsuitRole = (typeof LAWSUIT_ROLES)[number];

export const LAWSUIT_STATUSES = [
  'em_andamento',
  'suspensa',
  'sentenciada',
  'em_recurso',
  'arquivada',
  'encerrada',
] as const;
export type LawsuitStatus = (typeof LAWSUIT_STATUSES)[number];
