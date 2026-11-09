/**
 * Esteira de operações (pacote esteira-e-comite, ADR 0012 fase 3): as etapas, os resultados,
 * os status e o que cada etapa pede. Valores de domínio em português, como no contrato da API.
 */

/** Alçada padrão: acima de 5% do PL a operação vai ao comitê (decisão do usuário, 09/11/2026). */
export const DEFAULT_APPROVAL_LIMIT_PCT = 5;

export const SIDES = ['compra', 'venda'] as const;
export type Side = (typeof SIDES)[number];
export const SIDE_LABELS: Record<Side, string> = { compra: 'Compra', venda: 'Venda' };

export const STAGES = [
  'solicitacao',
  'analise',
  'pretrade',
  'aprovacao',
  'ordem',
  'conferencia',
] as const;
export type Stage = (typeof STAGES)[number];
/** As etapas que abrem atividade na fila: a solicitação é o que abre a operação. */
export type QueuedStage = Exclude<Stage, 'solicitacao'>;

export const STAGE_LABELS: Record<Stage, string> = {
  solicitacao: 'Solicitação',
  analise: 'Análise',
  pretrade: 'Pré-trade',
  aprovacao: 'Aprovação',
  ordem: 'Ordem',
  conferencia: 'Conferência',
};

export const STAGE_DESCRIPTIONS: Record<Stage, string> = {
  solicitacao: 'Quem propõe abre a operação com a tese.',
  analise: 'Parecer de crédito, obrigatório na compra de crédito privado.',
  pretrade:
    'Simulação de enquadramento sobre a carteira da data-base; desenquadramento bloqueante impede seguir.',
  aprovacao: 'Aprovação dentro da alçada; acima dela, o item da ata do comitê que a aprova.',
  ordem: 'A ordem enviada: data, quantidade, preço e contraparte.',
  conferencia: 'As boletas do livro que executaram a operação.',
};

/**
 * Prazo da atividade de cada etapa, em dias úteis (calendário ANBIMA). O sistema anterior
 * contava dias corridos (pacote, armadilha 12).
 */
export const STAGE_DUE_BUSINESS_DAYS: Record<QueuedStage, number> = {
  analise: 3,
  pretrade: 1,
  aprovacao: 2,
  ordem: 1,
  conferencia: 5,
};

/** A fila (área de `shared/domain/areas.ts`) de cada etapa; a ordem vai para a mesa do ativo. */
export const STAGE_AREAS: Record<Exclude<QueuedStage, 'ordem'>, string> = {
  analise: 'mesa-credito',
  pretrade: 'risco-compliance',
  aprovacao: 'gestao',
  conferencia: 'backoffice',
};
export const FALLBACK_ORDER_AREA = 'gestao';

export const RESULTS = ['positivo', 'ressalvas', 'negativo'] as const;
export type Result = (typeof RESULTS)[number];

/** O nome do resultado muda com a etapa: "favorável" na análise, "aprovada" na aprovação. */
export const RESULT_LABELS: Record<Stage, Record<Result, string>> = {
  solicitacao: { positivo: 'Solicitada', ressalvas: 'Solicitada', negativo: 'Retirada' },
  analise: {
    positivo: 'Favorável',
    ressalvas: 'Favorável com ressalvas',
    negativo: 'Desfavorável',
  },
  pretrade: {
    positivo: 'Enquadrada',
    ressalvas: 'Enquadrada com alertas',
    negativo: 'Desenquadrada',
  },
  aprovacao: { positivo: 'Aprovada', ressalvas: 'Aprovada com ressalvas', negativo: 'Reprovada' },
  ordem: { positivo: 'Ordem enviada', ressalvas: 'Ordem parcial', negativo: 'Ordem cancelada' },
  conferencia: {
    positivo: 'Conferida',
    ressalvas: 'Conferida com divergência',
    negativo: 'Não executada',
  },
};

export const OPERATION_STATUSES = ['em_andamento', 'concluida', 'reprovada', 'cancelada'] as const;
export type OperationStatus = (typeof OPERATION_STATUSES)[number];
export const OPERATION_STATUS_LABELS: Record<OperationStatus, string> = {
  em_andamento: 'Em andamento',
  concluida: 'Concluída',
  reprovada: 'Reprovada',
  cancelada: 'Cancelada',
};

/** Os segmentos do pré-trade. */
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

/** Um registro de etapa, como o motor o lê (o cancelamento não é etapa). */
export interface StageRecord {
  id: string;
  stage: Stage;
  result: Result;
  note: string | null;
  /** Aprovação: a data que vale (a da reunião, pelo comitê). */
  approvedOn: string | null;
  committeeItemId: string | null;
  recordedBy: string | null;
  /** Instante ISO do registro. */
  recordedAt: string;
}

export interface StageSituation {
  stage: Stage;
  required: boolean;
  /** O último registro da etapa (refazer acrescenta; vale o mais recente). */
  record: StageRecord | null;
  done: boolean;
}

export interface OperationSituation {
  stages: StageSituation[];
  /** A primeira etapa exigida ainda não feita; nula quando terminou. */
  currentStage: Stage | null;
  /** O que não impede, mas fica registrado. */
  caveats: string[];
  /** A data da aprovação: a da reunião, pelo comitê; a do registro, pelo gestor. */
  approvedOn: string | null;
}
