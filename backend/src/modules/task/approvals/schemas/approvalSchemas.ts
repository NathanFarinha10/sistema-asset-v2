import { z } from 'zod';

import { APPROVAL_VIEWS } from '../services/approvalService';

export const idParamsSchema = z.object({ id: z.uuid('Identificador inválido') });

export const listQuerySchema = z.object({
  visao: z.enum(APPROVAL_VIEWS).default('pendentes'),
});
export type ListQuery = z.output<typeof listQuerySchema>;

export const decisionSchema = z.object({
  decisao: z.enum(['aprovar', 'devolver', 'cancelar']),
  observacao: z
    .string()
    .trim()
    .max(1000)
    .nullish()
    .transform((v) => (v ? v : null)),
});
export type DecisionBody = z.output<typeof decisionSchema>;
