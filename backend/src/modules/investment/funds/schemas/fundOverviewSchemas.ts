import { z } from 'zod';

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');

export const fundOverviewQuerySchema = z.object({
  data: isoDay.optional(),
  conhecido: isoDay.optional(),
  busca: z.string().trim().max(120).optional(),
});
export type FundOverviewQuery = z.output<typeof fundOverviewQuerySchema>;

export const fundIdParamsSchema = z.object({ id: z.uuid('Informe um id de fundo válido') });

export const fundDetailQuerySchema = z.object({
  data: isoDay.optional(),
  conhecido: isoDay.optional(),
  historico: z.coerce.number().int().min(1).max(250).default(30),
});
export type FundDetailQuery = z.output<typeof fundDetailQuerySchema>;
