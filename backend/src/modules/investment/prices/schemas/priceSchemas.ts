import { z } from 'zod';

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');

export const overviewQuerySchema = z.object({ data: isoDay.optional() });
export type OverviewQuery = z.output<typeof overviewQuerySchema>;

export const instrumentParamsSchema = z.object({ id: z.uuid('Ativo inválido') });
export const manualParamsSchema = z.object({ id: z.uuid('Preço manual inválido') });

export const manualBodySchema = z.object({
  instrumento_id: z.uuid('Escolha o ativo'),
  data: isoDay,
  preco: z
    .number({ message: 'Informe o preço' })
    .positive('O preço tem de ser positivo')
    .finite('O preço tem de ser um número'),
  motivo: z
    .string()
    .trim()
    .min(10, 'Diga por que e de onde vem o preço, em pelo menos 10 caracteres')
    .max(2000),
});
export type ManualBody = z.output<typeof manualBodySchema>;

export const annulBodySchema = z.object({
  motivo: z.string().trim().min(10, 'Explique em pelo menos 10 caracteres').max(2000),
});
export type AnnulBody = z.output<typeof annulBodySchema>;
