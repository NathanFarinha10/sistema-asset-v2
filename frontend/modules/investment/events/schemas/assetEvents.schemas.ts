import { z } from 'zod';

/** Respostas e corpos de `/investment/events/assets` (eventos de ativos, fase B). */

export const ASSET_EVENT_TYPE_IDS = ['rendimento', 'juros', 'amortizacao', 'vencimento'] as const;
export type AssetEventTypeId = (typeof ASSET_EVENT_TYPE_IDS)[number];

const assetEventType = z.object({ id: z.enum(ASSET_EVENT_TYPE_IDS), nome: z.string() });
export type AssetEventTypeOption = z.infer<typeof assetEventType>;

const assetOption = z.object({ id: z.string(), nome: z.string() });
export type AssetOption = z.infer<typeof assetOption>;

const assetEvent = z.object({
  id: z.string(),
  instrumento_id: z.string(),
  instrumento: z.string(),
  tipo: z.enum(ASSET_EVENT_TYPE_IDS),
  tipo_nome: z.string(),
  data_com: z.string(),
  data_pagamento: z.string(),
  valor_por_unidade: z.number(),
  nota: z.string().nullable(),
  livros: z.number(),
  valor_lancado: z.number(),
  pedido_por: z.string().nullable(),
  aprovado_por: z.string().nullable(),
  registrado_em: z.string(),
  anulado_em: z.string().nullable(),
  anulado_por: z.string().nullable(),
  motivo_da_anulacao: z.string().nullable(),
  pedido_de_anulacao_id: z.string().nullable(),
});
export type AssetEvent = z.infer<typeof assetEvent>;

export const assetOverviewResponseSchema = z.object({
  eventos_de_ativos: z.object({
    versao: z.string(),
    tipos: z.array(assetEventType),
    pedidos_pendentes: z.number(),
    ativos: z.array(assetOption),
    eventos: z.array(assetEvent),
  }),
});
export type AssetEventsOverview = z.infer<typeof assetOverviewResponseSchema>['eventos_de_ativos'];

const leg = z.object({
  conta: z.string(),
  quantidade: z.number().nullable(),
  valor: z.number(),
});
export type AssetEntryLeg = z.infer<typeof leg>;

const entry = z.object({
  id: z.string(),
  classe_id: z.string(),
  fundo: z.string(),
  classe: z.string().nullable(),
  tipo: z.string(),
  data: z.string(),
  descricao: z.string(),
  estornado: z.boolean(),
  pernas: z.array(leg),
});
export type AssetEntry = z.infer<typeof entry>;

const assetEventDetail = assetEvent
  .omit({ livros: true, valor_lancado: true, pedido_de_anulacao_id: true })
  .extend({
    pedido_de_anulacao_id: z.string().nullable().optional(),
    lancamentos: z.array(entry),
  });
export type AssetEventDetail = z.infer<typeof assetEventDetail>;

export const assetDetailResponseSchema = z.object({ evento: assetEventDetail });

const previewBook = z.object({
  classe_id: z.string(),
  fundo: z.string(),
  classe: z.string().nullable(),
  quantidade: z.number().nullable(),
  valor: z.number(),
  lancamentos: z.array(z.object({ tipo: z.string(), data: z.string(), descricao: z.string() })),
});
export type AssetPreviewBook = z.infer<typeof previewBook>;

export const assetPreviewResponseSchema = z.object({
  instrumento: z.string(),
  data_ex: z.string().nullable().optional(),
  total: z.number(),
  livros: z.array(previewBook),
});
export type AssetPreviewResult = z.infer<typeof assetPreviewResponseSchema>;

export const assetCreateResponseSchema = z.object({
  pedido_id: z.string(),
  livros: z.number(),
  total: z.number(),
});
export type AssetCreateResult = z.infer<typeof assetCreateResponseSchema>;

export const assetAnnulResponseSchema = z.object({ pedido_id: z.string() });

/** Corpos de `POST /preview` e `POST /`: validam o que a tela monta antes de enviar. */
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe uma data válida.');

export const assetPreviewBodySchema = z.object({
  instrumento_id: z.string().min(1, 'Escolha o ativo.'),
  tipo: z.enum(ASSET_EVENT_TYPE_IDS, { message: 'Escolha o tipo do evento.' }),
  data_com: isoDate,
  data_pagamento: isoDate,
  valor_por_unidade: z.number().positive('O valor por unidade precisa ser maior que zero.'),
});
export type AssetPreviewBody = z.infer<typeof assetPreviewBodySchema>;

export const assetCreateBodySchema = assetPreviewBodySchema.extend({
  nota: z.string().trim().max(500, 'A nota tem no máximo 500 caracteres.').optional(),
  motivo: z.string().trim().min(10, 'Informe a origem do evento, com pelo menos 10 caracteres.'),
});
export type AssetCreateBody = z.infer<typeof assetCreateBodySchema>;
