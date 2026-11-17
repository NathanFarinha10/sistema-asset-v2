import { z } from 'zod';

import { AREAS, FUND_AREAS } from '../utils/pipelineRules';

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
  fundo_id: uuid('o fundo').nullable().optional(),
  produto: z.string().trim().max(160).nullable().optional(),
  valor_esperado: money.nullable().optional(),
  probabilidade_pct: z.number().int().min(0).max(100).nullable().optional(),
  previsao_fechamento: day.nullable().optional(),
  responsavel_id: uuid('o responsável').nullable().optional(),
  observacoes: z.string().trim().max(4000).nullable().optional(),
});
export type CreateOpportunityBody = z.output<typeof createOpportunityBodySchema>;

/** Merge parcial: ausente não muda; `null` limpa. */
export const updateOpportunityBodySchema = createOpportunityBodySchema
  .omit({ area: true })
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

export const createStructuringBodySchema = z.object({
  area: z.enum(FUND_AREAS, { message: 'Área inválida' }),
  nome: z.string().trim().min(2, 'Dê um nome ao fundo').max(160),
  tipo: z.string().trim().min(2).max(60),
  montante_alvo: money.nullable().optional(),
  responsavel_id: uuid('o responsável').nullable().optional(),
  oportunidade_id: uuid('a oportunidade').nullable().optional(),
});
export type CreateStructuringBody = z.output<typeof createStructuringBodySchema>;

export const updateStructuringBodySchema = z
  .object({
    situacao: z.enum(['em_andamento', 'concluido', 'cancelado']).optional(),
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
  classe_id: uuid('a classe').nullable().optional(),
  meta: money.refine((v) => v > 0, 'A meta é maior que zero'),
  prazo: day.nullable().optional(),
  observacoes: z.string().trim().max(1000).optional(),
});
export type CreateTargetBody = z.output<typeof createTargetBodySchema>;
