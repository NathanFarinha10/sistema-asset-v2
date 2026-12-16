import { z } from 'zod';

import { BENCHMARK_KINDS } from '../utils/performance';

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');

export const classIdParamsSchema = z.object({ id: z.uuid('Informe um id de subclasse válido') });
export const benchmarkIdParamsSchema = z.object({ id: z.uuid('Informe um id válido') });

export const asOfQuerySchema = z.object({ data: isoDay.optional() });
export type AsOfQuery = z.output<typeof asOfQuerySchema>;

const optionalNumber = z
  .number({ message: 'Informe um número' })
  .nullish()
  .transform((v) => v ?? null);

export const benchmarkBodySchema = z.object({
  classe_id: z.uuid('Escolha a subclasse'),
  tipo: z.enum(BENCHMARK_KINDS, { message: 'Tipo de benchmark inválido' }),
  indice: z.string().trim().min(1, 'Escolha o índice').max(20),
  percentual: optionalNumber,
  spread: optionalNumber,
  vigente_desde: isoDay,
  origem: z
    .string()
    .trim()
    .min(5, 'Diga de onde vem o benchmark: regulamento, lâmina, ata')
    .max(500),
});
export type BenchmarkBody = z.output<typeof benchmarkBodySchema>;

export const endBenchmarkBodySchema = z.object({
  ate: z
    .union([isoDay, z.literal('')])
    .nullish()
    .transform((v) => v || null),
});
export type EndBenchmarkBody = z.output<typeof endBenchmarkBodySchema>;
