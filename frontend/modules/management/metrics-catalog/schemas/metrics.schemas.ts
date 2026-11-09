import { z } from 'zod';

/** Resposta de `/management/metrics` (ADR 0008), validada na borda. */
export const metricsResponseSchema = z.object({
  metricas: z.array(
    z.object({
      id: z.string(),
      nome: z.string(),
      definicao: z.string(),
      formula: z.string(),
      unidade: z.string(),
      fonte: z.string(),
      dono: z.string(),
      motor: z.string(),
      selo: z.enum(['oficial', 'gerencial', 'estimado']),
      telas: z.array(z.string()),
      observacoes: z.array(z.string()),
    })
  ),
});
export type Metric = z.infer<typeof metricsResponseSchema>['metricas'][number];
