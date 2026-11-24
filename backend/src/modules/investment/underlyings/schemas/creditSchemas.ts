import { z } from 'zod';

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');

/** O contexto bitemporal da URL: `?conhecido=` (como o sistema sabia em). */
export const creditQuerySchema = z.object({
  conhecido: isoDay.optional(),
});
export type CreditQuery = z.output<typeof creditQuerySchema>;

export const creditParamsSchema = z.object({ id: z.uuid('Informe um lastro válido') });
export type CreditParams = z.output<typeof creditParamsSchema>;

/** `POST /assessments`: a data dos números (padrão hoje). */
export const assessmentBodySchema = z.object({
  data_referencia: isoDay.optional(),
});
export type AssessmentBody = z.output<typeof assessmentBodySchema>;

/** POST /simulation: chave do grupo de devedor → id da faixa da régua para onde movê-lo. */
export const simulationBodySchema = z.object({
  cenarios: z.record(z.string().min(1), z.string().min(1)).default({}),
});
export type SimulationBody = z.output<typeof simulationBodySchema>;

export const runsQuerySchema = z.object({
  limite: z.coerce
    .number({ message: 'O limite deve ser um número' })
    .int()
    .min(1)
    .max(200)
    .default(30),
});
export type RunsQuery = z.output<typeof runsQuerySchema>;
