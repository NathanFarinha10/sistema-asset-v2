import { z } from 'zod';

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');

export const overviewQuerySchema = z.object({
  data: isoDay.optional(),
  comparar: isoDay.optional(),
});
export type OverviewQuery = z.output<typeof overviewQuerySchema>;
