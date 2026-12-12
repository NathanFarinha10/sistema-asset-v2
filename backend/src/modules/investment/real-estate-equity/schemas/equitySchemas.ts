import { z } from 'zod';

import { FLOW_RUBRIC_IDS } from '../utils/flowAdjustments';

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');

/** O contexto bitemporal da URL: `?data=` (números em) e `?conhecido=` (como sabíamos em). */
export const contextQuerySchema = z.object({
  data: isoDay.optional(),
  conhecido: isoDay.optional(),
});
export type ContextQuery = z.output<typeof contextQuerySchema>;

export const projectParamsSchema = z.object({ id: z.uuid('Informe um empreendimento válido') });
export type ProjectParams = z.output<typeof projectParamsSchema>;

export const projectQuerySchema = contextQuerySchema.extend({
  /** A taxa de desconto do DCF, em % a.a. */
  taxa: z.coerce
    .number({ message: 'A taxa deve ser um número' })
    .min(-50, 'A taxa mínima é −50% a.a.')
    .max(100, 'A taxa máxima é 100% a.a.')
    .optional(),
});
export type ProjectQuery = z.output<typeof projectQuerySchema>;

export const bookParamsSchema = z.object({ id: z.uuid('Informe um book válido') });
export type BookParams = z.output<typeof bookParamsSchema>;

const allocationSchema = z.object({
  empreendimento_id: z.uuid('Informe um empreendimento válido'),
  fatia: z
    .number({ message: 'A fatia deve ser um número' })
    .gt(0, 'A fatia deve ser maior que zero')
    .max(100, 'A fatia não passa de 100%'),
});

export const createBookBodySchema = z.object({
  nome: z.string().trim().min(1, 'Dê um nome ao book').max(120),
  observacoes: z.string().trim().max(1000).nullish(),
  alocacoes: z.array(allocationSchema).max(60, 'No máximo 60 empreendimentos').default([]),
});
export type CreateBookBody = z.output<typeof createBookBodySchema>;

/** `PATCH`: ausente não muda; a lista, quando vem, substitui a que valia. */
export const updateBookBodySchema = z
  .object({
    nome: z.string().trim().min(1).max(120).optional(),
    observacoes: z.string().trim().max(1000).nullable().optional(),
    alocacoes: z.array(allocationSchema).max(60, 'No máximo 60 empreendimentos').optional(),
    vigente_desde: isoDay.nullish(),
  })
  .refine(
    (body) =>
      body.nome !== undefined || body.observacoes !== undefined || body.alocacoes !== undefined,
    'Informe ao menos um campo para mudar',
  );
export type UpdateBookBody = z.output<typeof updateBookBodySchema>;

const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use o mês no formato AAAA-MM');

/** `PUT`: ajusta uma célula do fluxo (mês e rubrica) com valor e motivo. */
export const adjustFlowBodySchema = z.object({
  mes: monthSchema,
  rubrica: z.enum(FLOW_RUBRIC_IDS, { message: 'Rubrica desconhecida' }),
  valor: z
    .number({ message: 'O valor deve ser um número' })
    .min(-1_000_000_000_000, 'Valor fora do limite')
    .max(1_000_000_000_000, 'Valor fora do limite'),
  motivo: z.string().trim().min(3, 'Diga por que o valor mudou').max(500),
});
export type AdjustFlowBody = z.output<typeof adjustFlowBodySchema>;

export const releaseFlowParamsSchema = projectParamsSchema.extend({
  mes: monthSchema,
  rubrica: z.enum(FLOW_RUBRIC_IDS, { message: 'Rubrica desconhecida' }),
});
export type ReleaseFlowParams = z.output<typeof releaseFlowParamsSchema>;
