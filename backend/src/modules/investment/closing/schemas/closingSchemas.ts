import { z } from 'zod';

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');

export const dayQuerySchema = z.object({ data: isoDay.optional() });
export type DayQuery = z.output<typeof dayQuerySchema>;
