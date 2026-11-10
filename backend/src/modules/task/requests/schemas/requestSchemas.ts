import { z } from 'zod';

import { isValidArea } from '@shared/domain/areas';

import { REQUEST_VIEWS } from '../services/requestService';
import { REQUEST_CHANNELS, REQUESTER_KINDS } from '../utils/requestRules';

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => (v ? v : null));

export const idParamsSchema = z.object({ id: z.uuid('Identificador inválido') });

export const listQuerySchema = z.object({ visao: z.enum(REQUEST_VIEWS).default('abertas') });
export type ListQuery = z.output<typeof listQuerySchema>;

export const createRequestSchema = z.object({
  titulo: z.string().trim().min(3, 'Diga o que foi pedido').max(200),
  descricao: optionalText(4000),
  solicitante_tipo: z.enum(REQUESTER_KINDS, { message: 'Tipo de solicitante inválido' }),
  solicitante_nome: optionalText(200),
  canal: z.enum(REQUEST_CHANNELS, { message: 'Canal inválido' }),
  fundo_id: z
    .uuid()
    .nullish()
    .transform((v) => v ?? null),
  recebida_em: isoDay.nullish().transform((v) => v ?? null),
  prazo: isoDay.nullish().transform((v) => v ?? null),
});
export type CreateRequestBody = z.output<typeof createRequestSchema>;

export const triageSchema = z.object({
  area: z.string().refine(isValidArea, 'Área inválida'),
  /** Ausente não muda o prazo; nulo limpa. */
  prazo: isoDay.nullable().optional(),
});
export type TriageBody = z.output<typeof triageSchema>;

export const convertSchema = z.object({
  pessoa_id: z
    .uuid()
    .nullish()
    .transform((v) => v ?? null),
});

export const closeSchema = z.object({
  situacao: z.enum(['atendida', 'recusada']),
  resposta: optionalText(2000),
});
export type CloseBody = z.output<typeof closeSchema>;
