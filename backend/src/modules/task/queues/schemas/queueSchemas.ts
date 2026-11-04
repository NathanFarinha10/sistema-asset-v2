import { z } from 'zod';

import { isValidArea } from '@shared/domain/areas';

const area = z.string().refine(isValidArea, { message: 'Área inválida' });
const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');

export const PRIORITY_FROM_PT = {
  urgente: 'URGENT',
  alta: 'HIGH',
  media: 'MEDIUM',
  baixa: 'LOW',
} as const;

export const listItemsQuerySchema = z.object({
  visao: z
    .enum(['abertos', 'na_fila', 'comigo', 'fechados', 'todos'], { message: 'Visão inválida' })
    .default('abertos'),
  area: area.optional(),
  pendencias: z
    .enum(['true', 'false'], { message: 'Use true ou false' })
    .transform((value) => value === 'true')
    .optional(),
  tipo: z.string().trim().max(60).optional(),
  fundo: z.uuid('Informe um id de fundo válido').optional(),
});
export type ListItemsQuery = z.output<typeof listItemsQuerySchema>;

export const itemIdParamsSchema = z.object({ id: z.uuid('Informe um id de item válido') });

export const createItemBodySchema = z.object({
  titulo: z.string().trim().min(3, 'O título tem pelo menos 3 caracteres').max(200),
  descricao: z.string().trim().max(4000).nullable().optional(),
  area: area.nullable().optional(),
  prioridade: z.enum(['urgente', 'alta', 'media', 'baixa']).default('media'),
  prazo: isoDay.nullable().optional(),
  fundo_id: z.uuid('Informe um id de fundo válido').nullable().optional(),
});
export type CreateItemBody = z.output<typeof createItemBodySchema>;

export const QUEUE_ACTIONS_PT = [
  'puxar',
  'devolver',
  'aguardar',
  'retomar',
  'resolver',
  'cancelar',
  'reabrir',
  'mover',
  'comentar',
] as const;

export const actionBodySchema = z
  .object({
    acao: z.enum(QUEUE_ACTIONS_PT, { message: 'Ação inválida' }),
    comentario: z.string().trim().max(4000).optional(),
    area: area.optional(),
  })
  .refine((body) => body.acao !== 'mover' || !!body.area, {
    message: 'Informe a área de destino',
    path: ['area'],
  });
export type ActionBody = z.output<typeof actionBodySchema>;
