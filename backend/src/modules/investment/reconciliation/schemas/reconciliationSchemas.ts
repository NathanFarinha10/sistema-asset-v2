import { z } from 'zod';

import { BREAK_CAUSES, BREAK_STATUSES } from '../utils/policy';

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');

export const breakIdParamsSchema = z.object({ id: z.uuid('Informe um id de quebra válido') });

export const runBodySchema = z.object({
  classe_id: z.uuid('Escolha a classe'),
  data: isoDay,
});
export type RunBody = z.output<typeof runBodySchema>;

export const listBreaksQuerySchema = z.object({
  situacao: z.enum(BREAK_STATUSES, { message: 'Situação inválida' }).optional(),
  classe_id: z.uuid().optional(),
  fundo_id: z.uuid().optional(),
});
export type ListBreaksQuery = z.output<typeof listBreaksQuerySchema>;

const cause = z.enum(BREAK_CAUSES, { message: 'Escolha a causa' });

export const causeBodySchema = z.object({
  causa: cause,
  observacao: z
    .string()
    .trim()
    .max(2000)
    .nullish()
    .transform((v) => v || null),
});
export type CauseBody = z.output<typeof causeBodySchema>;

export const justifyBodySchema = z.object({
  causa: cause,
  motivo: z.string().trim().min(10, 'Explique em pelo menos 10 caracteres').max(2000),
});
export type JustifyBody = z.output<typeof justifyBodySchema>;

export const ticketBodySchema = z.object({
  referencia: z
    .string()
    .trim()
    .max(120)
    .nullish()
    .transform((v) => v || null),
  texto: z.string().trim().min(5, 'Diga o que foi perguntado ao administrador').max(4000),
});
export type TicketBody = z.output<typeof ticketBodySchema>;

export const investigationQuerySchema = z.object({
  classe_id: z.uuid('Escolha a classe'),
  data: isoDay.optional(),
});
export type InvestigationQuery = z.output<typeof investigationQuerySchema>;
