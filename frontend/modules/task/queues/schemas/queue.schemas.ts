import { z } from 'zod';

/** Respostas de `/task/queues`, validadas na borda. */

export const itemSchema = z.object({
  id: z.string(),
  origem: z.string(),
  tipo: z.string(),
  titulo: z.string(),
  descricao: z.string().nullable(),
  area: z.string().nullable(),
  area_nome: z.string().nullable(),
  responsavel: z.object({ id: z.string(), nome: z.string() }).nullable(),
  situacao: z.string(),
  prioridade: z.string(),
  prazo: z.string().nullable(),
  atrasado: z.boolean(),
  na_fila_desde: z.string().nullable(),
  puxado_em: z.string().nullable(),
  espera_dias: z.number().nullable(),
  assunto: z.object({
    tipo: z.string().nullable(),
    id: z.string().nullable(),
    rotulo: z.string().nullable(),
  }),
  fundo_id: z.string().nullable(),
  detalhes: z.record(z.string(), z.unknown()),
  onde_resolver: z.string().nullable(),
  criado_em: z.string(),
  fechado_em: z.string().nullable(),
});
export type QueueItem = z.infer<typeof itemSchema>;

export const itemListResponseSchema = z.object({
  itens: z.array(itemSchema),
  hoje: z.string(),
  limite: z.number(),
});
export type ItemListResponse = z.infer<typeof itemListResponseSchema>;

export const summaryResponseSchema = z.object({
  filas: z.array(
    z.object({
      area: z.string(),
      nome: z.string(),
      na_fila: z.number(),
      com_alguem: z.number(),
      atrasados: z.number(),
      espera_max_dias: z.number().nullable(),
      espera_media_dias: z.number().nullable(),
      proximos: z.array(itemSchema),
    })
  ),
});
export type QueueSummary = z.infer<typeof summaryResponseSchema>['filas'][number];

export const itemDetailResponseSchema = z.object({
  item: itemSchema.extend({
    referencia: z.unknown().nullable(),
    eventos: z.array(
      z.object({
        tipo: z.string(),
        de: z.string().nullable(),
        para: z.string().nullable(),
        comentario: z.string().nullable(),
        por: z.object({ id: z.string(), nome: z.string() }).nullable(),
        em: z.string(),
      })
    ),
  }),
});
export type QueueItemDetail = z.infer<typeof itemDetailResponseSchema>['item'];
