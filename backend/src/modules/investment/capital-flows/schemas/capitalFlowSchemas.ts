import { z } from 'zod';

import { FLOW_KINDS } from '@shared/domain/capitalFlows';

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');

export const fundParamsSchema = z.object({ fundoId: z.uuid('Informe um fundo válido') });
export const flowParamsSchema = z.object({ id: z.uuid('Informe um lançamento válido') });

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => value || null);

/** `POST /funds/:fundoId/flows`: o canal não vem no corpo, é o do condomínio do fundo. */
export const flowBodySchema = z.object({
  classe_id: z.uuid('Escolha a subclasse'),
  tipo: z.enum(FLOW_KINDS, { message: 'Escolha aporte ou resgate' }),
  data_liquidacao: isoDay,
  data_solicitacao: isoDay.nullish().transform((value) => value ?? null),
  valor: z.number({ message: 'Informe o valor em R$' }).positive('O valor tem de ser positivo'),
  cotas: z
    .number()
    .positive('As cotas têm de ser positivas')
    .nullish()
    .transform((value) => value ?? null),
  identificacao: optionalText(120),
  oferta: optionalText(120),
  nota: optionalText(500),
});
export type FlowBody = z.output<typeof flowBodySchema>;

export const annulBodySchema = z.object({
  motivo: z.string().trim().min(5, 'Diga por que o lançamento é anulado').max(500),
});
export type AnnulBody = z.output<typeof annulBodySchema>;

const patchText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((value) => (value === undefined ? undefined : value || null));

/**
 * `PATCH /flows/:id`: a correção, em merge parcial (ausente não muda, `null` limpa). O tipo não se
 * corrige: aporte continua aporte. O motivo é obrigatório, porque corrigir é anular e lançar de novo.
 */
export const correctBodySchema = z.object({
  classe_id: z.uuid('Escolha a subclasse').optional(),
  data_liquidacao: isoDay.optional(),
  data_solicitacao: isoDay.nullable().optional(),
  valor: z.number().positive('O valor tem de ser positivo').optional(),
  cotas: z.number().positive('As cotas têm de ser positivas').nullable().optional(),
  identificacao: patchText(120),
  oferta: patchText(120),
  nota: patchText(500),
  motivo: z.string().trim().min(5, 'Diga por que o lançamento é corrigido').max(500),
});
export type CorrectBody = z.output<typeof correctBodySchema>;
