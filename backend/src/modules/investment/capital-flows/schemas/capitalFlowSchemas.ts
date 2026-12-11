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
  classe_id: z.uuid('Escolha a classe'),
  tipo: z.enum(FLOW_KINDS, { message: 'Escolha aporte ou resgate' }),
  data_liquidacao: isoDay,
  data_solicitacao: isoDay.nullish().transform((value) => value ?? null),
  valor: z.number({ message: 'Informe o valor em R$' }).positive('O valor tem de ser positivo'),
  cotas: z
    .number()
    .positive('As cotas têm de ser positivas')
    .nullish()
    .transform((value) => value ?? null),
  oferta: optionalText(120),
  nota: optionalText(500),
});
export type FlowBody = z.output<typeof flowBodySchema>;

export const annulBodySchema = z.object({
  motivo: z.string().trim().min(5, 'Diga por que o lançamento é anulado').max(500),
});
export type AnnulBody = z.output<typeof annulBodySchema>;
