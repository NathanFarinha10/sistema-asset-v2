import { z } from 'zod';

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');

export const dayQuerySchema = z.object({ data: isoDay.optional() });
export type DayQuery = z.output<typeof dayQuerySchema>;

export const upcomingQuerySchema = z.object({
  data: isoDay.optional(),
  dias: z.coerce.number().int().min(1).max(180).default(30),
});
export type UpcomingQuery = z.output<typeof upcomingQuerySchema>;
