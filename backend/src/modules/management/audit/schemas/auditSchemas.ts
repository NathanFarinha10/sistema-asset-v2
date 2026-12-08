import { z } from 'zod';

import { AUDIT_KIND_IDS, AUDIT_OUTCOME_IDS } from '../utils/auditRules';

/** Os filtros da trilha; todos opcionais e combináveis (português, `snake_case`). */

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');

const filters = {
  pessoa_id: z.uuid('Informe uma pessoa válida').optional(),
  tipo: z.enum(AUDIT_KIND_IDS, { message: 'Tipo inválido' }).optional(),
  resultado: z.enum(AUDIT_OUTCOME_IDS, { message: 'Resultado inválido' }).optional(),
  area: z.string().trim().min(1).max(120).optional(),
  entidade: z.string().trim().min(1).max(120).optional(),
  de: day.optional(),
  ate: day.optional(),
  busca: z.string().trim().min(1).max(120).optional(),
};

const refineRange = <T extends { de?: string; ate?: string }>(value: T, ctx: z.RefinementCtx) => {
  if (value.de && value.ate && value.de > value.ate) {
    ctx.addIssue({
      code: 'custom',
      path: ['ate'],
      message: 'A data final não pode ser anterior à inicial',
    });
  }
};

export const eventsQuerySchema = z
  .object({
    ...filters,
    pagina: z.coerce.number().int().min(1).max(100000).default(1),
    por_pagina: z.coerce.number().int().min(1).max(200).default(50),
  })
  .superRefine(refineRange);
export type EventsQuery = z.output<typeof eventsQuerySchema>;

export const exportQuerySchema = z.object(filters).superRefine(refineRange);
export type ExportQuery = z.output<typeof exportQuerySchema>;
