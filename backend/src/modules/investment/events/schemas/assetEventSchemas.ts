import { z } from 'zod';

import { ASSET_EVENT_KINDS } from '../utils/assetEvents';

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');

export const assetEventIdParamsSchema = z.object({ id: z.uuid('Informe um id de evento válido') });

export const assetDraftSchema = z.object({
  instrumento_id: z.uuid('Escolha o ativo'),
  tipo: z.enum(ASSET_EVENT_KINDS, { message: 'Tipo de evento inválido' }),
  data_com: isoDay,
  data_pagamento: isoDay,
  valor_por_unidade: z
    .number({ message: 'Informe o valor por unidade' })
    .positive('O valor por unidade tem de ser positivo'),
});
export type AssetDraftBody = z.output<typeof assetDraftSchema>;

export const assetRequestBodySchema = assetDraftSchema.extend({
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
export type AssetRequestBody = z.output<typeof assetRequestBodySchema>;
