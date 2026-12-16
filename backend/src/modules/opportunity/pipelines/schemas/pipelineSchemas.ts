import { z } from 'zod';

import {
  AREAS,
  DOCUMENT_TYPES,
  FUND_AREAS,
  PARTICIPANT_ROLES,
  VERDICTS,
  VIABILITY_CLASS_TYPES,
} from '../utils/pipelineRules';

/** Os contratos dos funis de Oportunidades (português, `snake_case`). */

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');
const uuid = (label: string) => z.uuid(`Informe ${label} válido`);
const money = z.number().min(0, 'O valor não pode ser negativo').max(1e13);

export const areaQuerySchema = z.object({
  area: z.enum(AREAS, { message: 'Área inválida' }),
});
/** Estruturação e operacionalizados são só das áreas que tocam fundos. */
export const fundAreaQuerySchema = z.object({
  area: z.enum(FUND_AREAS, { message: 'Área inválida' }),
});
export const idParamsSchema = z.object({ id: uuid('um id') });
export const peopleQuerySchema = z.object({
  busca: z.string().trim().min(2, 'Digite ao menos 2 letras').max(80),
});

export const createOpportunityBodySchema = z.object({
  area: z.enum(AREAS, { message: 'Área inválida' }),
  titulo: z.string().trim().min(2, 'Dê um título à oportunidade').max(160),
  pessoa_id: uuid('a pessoa').nullable().optional(),
  /** Funil de investidores: a relação do cadastro de Relações com Investidores (obrigatória ao criar). */
  parte_id: uuid('a relação').nullable().optional(),
  /** O cliente ou parceiro como texto: obrigatório no funil de fundos (conferido no service). */
  cliente: z.string().trim().max(160).nullable().optional(),
  fundo_id: uuid('o fundo').nullable().optional(),
  produto: z.string().trim().max(160).nullable().optional(),
  valor_esperado: money.nullable().optional(),
  probabilidade_pct: z.number().int().min(0).max(100).nullable().optional(),
  previsao_fechamento: day.nullable().optional(),
  responsavel_id: uuid('o responsável').nullable().optional(),
  /** Funil de fundos: a fila de Atividades que responde pela oportunidade (slug da área). */
  responsavel_fila: z.string().trim().min(1).max(40).nullable().optional(),
  observacoes: z.string().trim().max(4000).nullable().optional(),
});
export type CreateOpportunityBody = z.output<typeof createOpportunityBodySchema>;

/** Merge parcial: ausente não muda; `null` limpa. A fila só se escolhe ao criar. */
export const updateOpportunityBodySchema = createOpportunityBodySchema
  .omit({ area: true, responsavel_fila: true })
  .partial()
  .refine((body) => Object.keys(body).length > 0, 'Nada a mudar');
export type UpdateOpportunityBody = z.output<typeof updateOpportunityBodySchema>;

export const moveStageBodySchema = z.object({
  /** A etapa é conferida contra o funil da área no service. */
  etapa: z.string().trim().min(1, 'Informe a etapa').max(40),
  motivo: z.string().trim().max(1000).optional(),
  nota: z.string().trim().max(1000).optional(),
});
export type MoveStageBody = z.output<typeof moveStageBodySchema>;

/**
 * O pedido de aprovação de uma etapa do funil de fundos, direcionado a um usuário (7/12/2026).
 * Quem recebe aprova em Atividades › Aprovações; aprovada a etapa, a oportunidade avança.
 */
export const approvalBodySchema = z.object({
  etapa: z.string().trim().min(1, 'Informe a etapa').max(40),
  aprovacao: z.string().trim().min(1, 'Informe a aprovação').max(40),
  aprovador_id: uuid('o aprovador'),
  nota: z.string().trim().max(1000).optional(),
});
export type ApprovalBody = z.output<typeof approvalBodySchema>;

export const revokeApprovalBodySchema = z.object({
  motivo: z.string().trim().min(3, 'Diga por que a aprovação cai').max(500),
});

/** Atribuir a oportunidade de fundo ou o ativo em análise: uma pessoa ou uma fila, e o que o novo responsável deve saber. */
export const assignBodySchema = z
  .object({
    responsavel_id: uuid('o responsável').optional(),
    responsavel_fila: z.string().trim().min(1).max(40).optional(),
    nota: z.string().trim().max(1000).optional(),
  })
  .refine((b) => Boolean(b.responsavel_id) !== Boolean(b.responsavel_fila), {
    message: 'Escolha uma pessoa ou uma fila.',
    path: ['responsavel_id'],
  });
export type AssignBody = z.output<typeof assignBodySchema>;

/** Marcar ou desmarcar um item do checklist de uma etapa. */
export const checklistBodySchema = z.object({
  etapa: z.string().trim().min(1, 'Informe a etapa').max(40),
  item: z.string().trim().min(1, 'Informe o item').max(40),
  feito: z.boolean(),
});
export type ChecklistBody = z.output<typeof checklistBodySchema>;
const percent = z.number().min(-100, 'Percentual inválido').max(1000, 'Percentual inválido');

const viabilityClassSchema = z.object({
  nome: z.string().trim().min(1, 'Dê um nome à subclasse').max(80),
  tipo: z.enum(VIABILITY_CLASS_TYPES, { message: 'Escolha o tipo da subclasse' }),
  valor_alvo: money.nullable().optional(),
  retorno_esperado: percent.nullable().optional(),
  base_retorno: z.string().trim().max(60).nullable().optional(),
});

const optionalText = z.string().trim().max(1000).nullable().optional();

export const viabilityBodySchema = z.object({
  classes: z.array(viabilityClassSchema).max(12, 'No máximo 12 subclasses').optional(),
  publico_alvo: optionalText,
  taxa_administracao: z.number().min(0).max(100).nullable().optional(),
  taxa_performance: z.number().min(0).max(100).nullable().optional(),
  subordinacao_pct: z.number().min(0).max(100).nullable().optional(),
  captacao_minima: money.nullable().optional(),
  liquidez: optionalText,
  lastro_garantias: optionalText,
  valor_alvo: money.nullable().optional(),
  retorno_esperado: percent.nullable().optional(),
  base_retorno: z.string().trim().max(60).nullable().optional(),
  taxa_gestao: z.number().min(0).max(100).nullable().optional(),
  prazo_meses: z.number().int().min(1).max(600).nullable().optional(),
  parecer: z.enum(VERDICTS, { message: 'Escolha o parecer' }),
  justificativa: z.string().trim().min(3, 'Explique o parecer').max(4000),
  estudo_id: uuid('o estudo').nullable().optional(),
});
export type ViabilityBody = z.output<typeof viabilityBodySchema>;

/** O corpo do envio de documento vem como `multipart/form-data` (texto), com o arquivo. */
export const documentBodySchema = z.object({
  tipo: z.enum(DOCUMENT_TYPES, { message: 'Escolha o tipo do documento' }),
  titulo: z.string().trim().min(2, 'Dê um título ao documento').max(200),
});
export type DocumentBody = z.output<typeof documentBodySchema>;

/** Excluir pede o motivo (duplicado, lançado por engano…); fica guardado com quem excluiu. */
export const deleteBodySchema = z.object({
  motivo: z.string().trim().min(3, 'Informe o motivo da exclusão').max(1000),
});
export type DeleteBody = z.output<typeof deleteBodySchema>;

export const withdrawBodySchema = z.object({
  motivo: z.string().trim().min(3, 'Diga por que o documento sai').max(500),
});

export const participantBodySchema = z.object({
  papel: z.enum(PARTICIPANT_ROLES, { message: 'Escolha o papel' }),
  pessoa_id: uuid('a pessoa'),
  observacoes: z.string().trim().max(500).optional(),
});
export type ParticipantBody = z.output<typeof participantBodySchema>;

export const updateStructuringBodySchema = z
  .object({
    fundo_id: uuid('o fundo').nullable().optional(),
    montante_alvo: money.nullable().optional(),
    responsavel_id: uuid('o responsável').nullable().optional(),
  })
  .refine((body) => Object.keys(body).length > 0, 'Nada a mudar');
export type UpdateStructuringBody = z.output<typeof updateStructuringBodySchema>;

export const updateActivityBodySchema = z
  .object({
    situacao: z.enum(['pendente', 'concluida']).optional(),
    responsavel_id: uuid('o responsável').nullable().optional(),
    prazo: day.nullable().optional(),
  })
  .refine((body) => Object.keys(body).length > 0, 'Nada a mudar');
export type UpdateActivityBody = z.output<typeof updateActivityBodySchema>;

export const markOperationalBodySchema = z.object({
  area: z.enum(FUND_AREAS, { message: 'Área inválida' }),
  fundo_id: uuid('o fundo'),
  observacoes: z.string().trim().max(1000).optional(),
});
export type MarkOperationalBody = z.output<typeof markOperationalBodySchema>;

export const createTargetBodySchema = z.object({
  fundo_id: uuid('o fundo'),
  classe_id: uuid('a subclasse').nullable().optional(),
  meta: money.refine((v) => v > 0, 'A meta é maior que zero'),
  prazo: day.nullable().optional(),
  observacoes: z.string().trim().max(1000).optional(),
});
export type CreateTargetBody = z.output<typeof createTargetBodySchema>;
