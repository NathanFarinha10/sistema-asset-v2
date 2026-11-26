import { z } from 'zod';

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');

export const overviewQuerySchema = z.object({
  data: isoDay.optional(),
});
export type OverviewQuery = z.output<typeof overviewQuerySchema>;

/** A janela dos gráficos, em meses até a data; 0 é desde o início das séries guardadas. */
export const HISTORY_WINDOWS = [12, 36, 0] as const;

export const historyQuerySchema = z.object({
  data: isoDay.optional(),
  meses: z.coerce
    .number()
    .int()
    .refine((m) => (HISTORY_WINDOWS as readonly number[]).includes(m), {
      message: 'Use 12, 36 ou 0 (todo o histórico)',
    })
    .default(12),
});
export type HistoryQuery = z.output<typeof historyQuerySchema>;
