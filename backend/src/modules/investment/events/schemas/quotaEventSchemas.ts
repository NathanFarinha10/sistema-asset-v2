import { z } from 'zod';

import { QUOTA_EVENT_KINDS } from '@shared/domain/quotaEvents';

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');
const positive = z.number({ message: 'Informe um número' }).positive('O valor tem de ser positivo');

export const classIdParamsSchema = z.object({ id: z.uuid('Informe um id de subclasse válido') });
export const eventIdParamsSchema = z.object({ id: z.uuid('Informe um id de evento válido') });

export const previewBodySchema = z.object({
  classe_id: z.uuid('Escolha a subclasse'),
  tipo: z.enum(['amortizacao', 'rendimento'], {
    message: 'A lista é de amortização ou rendimento',
  }),
  texto: z.string().min(1, 'Cole a lista').max(60_000, 'A lista é grande demais'),
});
export type PreviewBody = z.output<typeof previewBodySchema>;

export const requestBodySchema = z.object({
  classe_id: z.uuid('Escolha a subclasse'),
  tipo: z.enum(QUOTA_EVENT_KINDS, { message: 'Tipo de evento inválido' }),
  eventos: z
    .array(
      z.object({
        data: isoDay,
        valor_total: positive.nullish().transform((v) => v ?? null),
        valor_por_cota: positive.nullish().transform((v) => v ?? null),
        fator: positive.nullish().transform((v) => v ?? null),
      }),
    )
    .min(1, 'A lista está vazia')
    .max(1000, 'No máximo 1000 eventos por pedido'),
  nota: z
    .string()
    .trim()
    .max(500)
    .nullish()
    .transform((v) => v || null),
  motivo: z
    .string()
    .trim()
    .min(10, 'Diga de onde vem o evento, em pelo menos 10 caracteres')
    .max(2000),
});
export type RequestBody = z.output<typeof requestBodySchema>;

export const editBodySchema = z.object({
  data: isoDay.optional(),
  valor_total: positive.optional(),
  valor_por_cota: positive.optional(),
  fator: positive.optional(),
  /** `null` limpa a nota; ausente não muda. */
  nota: z
    .string()
    .trim()
    .max(500)
    .nullish()
    .transform((v) => (v === undefined ? undefined : v || null)),
  motivo: z
    .string()
    .trim()
    .min(10, 'Diga o que mudou e por quê, em pelo menos 10 caracteres')
    .max(2000),
});
export type EditBody = z.output<typeof editBodySchema>;

export const annulBodySchema = z.object({
  motivo: z.string().trim().min(10, 'Explique em pelo menos 10 caracteres').max(2000),
});
export type AnnulBody = z.output<typeof annulBodySchema>;
