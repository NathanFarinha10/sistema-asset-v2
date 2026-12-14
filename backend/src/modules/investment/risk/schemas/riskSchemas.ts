import { z } from 'zod';

import { STRESS_CATEGORIES } from '../utils/policy';

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');

export const idParamsSchema = z.object({ id: z.uuid('Informe um id válido') });

export const fundQuerySchema = z.object({
  /** A data da avaliação a mostrar; sem ela, a última gravada. */
  data: isoDay.optional(),
});
export type FundQuery = z.output<typeof fundQuerySchema>;

export const runBodySchema = z.object({
  data: isoDay.optional(),
  /** Só este fundo; sem ele, todos os fundos. */
  fundo_id: z.uuid('Informe um id válido').optional(),
});
export type RunBody = z.output<typeof runBodySchema>;

const shock = z
  .number({ message: 'O choque é um número em % do valor' })
  .min(-100, 'O choque não pode passar de −100%')
  .max(1000, 'Choque acima de +1.000% não faz sentido');

export const scenarioBodySchema = z.object({
  nome: z.string().trim().min(3, 'Dê um nome ao cenário').max(120),
  descricao: z.string().trim().min(10, 'Descreva o cenário em pelo menos 10 caracteres').max(2000),
  choques: z
    .partialRecord(z.enum(STRESS_CATEGORIES), shock)
    .refine((v) => Object.keys(v).length > 0, 'Informe o choque de ao menos uma categoria'),
  dono: z.string().trim().min(3, 'Diga quem responde pelos números').max(160),
  vigencia_desde: isoDay,
});
export type ScenarioBody = z.output<typeof scenarioBodySchema>;

export const endScenarioBodySchema = z.object({ ate: isoDay });
export type EndScenarioBody = z.output<typeof endScenarioBodySchema>;
