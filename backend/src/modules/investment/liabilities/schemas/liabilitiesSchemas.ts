import { z } from 'zod';

import { MOVEMENT_KINDS } from '../utils/liabilities';

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');

export const idParamsSchema = z.object({ id: z.uuid('Informe um id válido') });

export const dateQuerySchema = z.object({ data: isoDay.optional() });
export type DateQuery = z.output<typeof dateQuerySchema>;

export const movementBodySchema = z.object({
  papel_id: z.uuid('Escolha o cotista'),
  tipo: z.enum(MOVEMENT_KINDS, { message: 'Escolha aplicação, resgate ou come-cotas' }),
  data_de_cotizacao: isoDay,
  data_de_liquidacao: isoDay.nullish().transform((v) => v ?? null),
  cotas: z.number({ message: 'Informe as cotas' }).positive('As cotas têm de ser positivas'),
  valor: z.number({ message: 'Informe o valor em R$' }).positive('O valor tem de ser positivo'),
  cota: z
    .number()
    .positive('A cota tem de ser positiva')
    .nullish()
    .transform((v) => v ?? null),
  observacao: z
    .string()
    .trim()
    .max(500)
    .nullish()
    .transform((v) => v || null),
});
export type MovementBody = z.output<typeof movementBodySchema>;

export const annulBodySchema = z.object({
  motivo: z.string().trim().min(5, 'Diga por que a movimentação é anulada').max(500),
});
export type AnnulBody = z.output<typeof annulBodySchema>;
