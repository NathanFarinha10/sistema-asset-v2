import { z } from 'zod';

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');

/** O contexto bitemporal da URL: `?conhecido=` (como o sistema sabia em). */
export const creditQuerySchema = z.object({
  conhecido: isoDay.optional(),
});
export type CreditQuery = z.output<typeof creditQuerySchema>;

export const creditParamsSchema = z.object({ id: z.uuid('Informe um lastro válido') });
export type CreditParams = z.output<typeof creditParamsSchema>;
