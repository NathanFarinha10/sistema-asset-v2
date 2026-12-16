import { z } from 'zod';

/** Respostas e corpos de `/investment/events/quota` (eventos de cota). */

export const EVENT_TYPE_IDS = ['amortizacao', 'rendimento', 'grupamento'] as const;
export type EventTypeId = (typeof EVENT_TYPE_IDS)[number];

const metric = z.object({
  id: z.string(),
  nome: z.string(),
  definicao: z.string(),
  selo: z.string(),
});
export type EventsMetric = z.infer<typeof metric>;

const eventType = z.object({ id: z.enum(EVENT_TYPE_IDS), nome: z.string() });
export type EventTypeOption = z.infer<typeof eventType>;

const classRow = z.object({
  classe_id: z.string(),
  classe: z.string(),
  fundo_id: z.string(),
  fundo: z.string(),
  carteiras: z.number(),
  primeira_carteira: z.string().nullable(),
  ultima_carteira: z.string().nullable(),
  eventos: z.number(),
  sem_segundo_olho: z.number(),
  total_pago: z.number(),
  fora_do_ajuste: z.number(),
  retorno_bruto: z.number().nullable(),
  retorno_ajustado: z.number().nullable(),
  candidatos: z.number(),
});
export type EventsClass = z.infer<typeof classRow>;

export const overviewResponseSchema = z.object({
  eventos: z.object({
    versao: z.string(),
    tipos: z.array(eventType),
    metricas: z.array(metric),
    classes: z.array(classRow),
  }),
});
export type EventsOverview = z.infer<typeof overviewResponseSchema>['eventos'];

const seriesPoint = z.object({
  data: z.string(),
  fonte: z.string(),
  cota: z.number(),
  cota_ajustada: z.number(),
  cotas: z.number().nullable(),
});
export type SeriesPoint = z.infer<typeof seriesPoint>;

const quotaEvent = z.object({
  id: z.string(),
  data: z.string(),
  tipo: z.enum(EVENT_TYPE_IDS),
  tipo_nome: z.string(),
  valor_total: z.number().nullable(),
  valor_por_cota: z.number().nullable(),
  fator: z.number().nullable(),
  nota: z.string().nullable(),
  origem: z.enum(['manual', 'sistema_anterior']),
  segundo_olho: z.boolean(),
  pedido_por: z.string().nullable(),
  aprovado_por: z.string().nullable(),
  origem_no_sistema_anterior: z.enum(['manual', 'memoria']).nullable(),
  registrado_em: z.string(),
  anulado_em: z.string().nullable(),
  anulado_por: z.string().nullable(),
  motivo_da_anulacao: z.string().nullable(),
  pedido_de_anulacao_id: z.string().nullable(),
});
export type QuotaEvent = z.infer<typeof quotaEvent>;

const candidate = z.object({
  data: z.string(),
  tipo: z.enum(['pagamento', 'grupamento']),
  valor_total: z.number().nullable(),
  valor_por_cota: z.number().nullable(),
  fator: z.number().nullable(),
  variacao_da_cota: z.number(),
  texto: z.string(),
});
export type EventCandidate = z.infer<typeof candidate>;

const outsideAdjustment = z.object({ data: z.string(), tipo: z.string(), motivo: z.string() });
export type OutsideAdjustment = z.infer<typeof outsideAdjustment>;

const classDetail = z.object({
  classe_id: z.string(),
  classe: z.string(),
  fundo_id: z.string(),
  fundo: z.string(),
  retorno_bruto: z.number().nullable(),
  retorno_ajustado: z.number().nullable(),
  serie: z.array(seriesPoint),
  eventos: z.array(quotaEvent),
  aplicados: z.array(
    z.object({
      data_do_evento: z.string(),
      data_na_serie: z.string(),
      tipo: z.string(),
      fator_sobre_o_passado: z.number(),
      valor_por_cota: z.number().nullable(),
    })
  ),
  fora_do_ajuste: z.array(outsideAdjustment),
  candidatos: z.array(candidate),
  pedidos_pendentes: z.array(z.string()),
});
export type ClassDetail = z.infer<typeof classDetail>;

export const classDetailResponseSchema = z.object({ classe: classDetail });

const previewLine = z.object({
  data: z.string(),
  valor_por_cota: z.number(),
  valor_total: z.number().nullable(),
  cotas: z.number().nullable(),
  problema: z.string().nullable(),
});
export type PreviewLine = z.infer<typeof previewLine>;

export const previewResponseSchema = z.object({
  linhas: z.array(previewLine),
  erros: z.array(z.object({ linha: z.number(), texto: z.string(), motivo: z.string() })),
});
export type PreviewResult = z.infer<typeof previewResponseSchema>;

export const createResponseSchema = z.object({ pedido_id: z.string(), eventos: z.number() });
export type CreateResult = z.infer<typeof createResponseSchema>;

export const annulResponseSchema = z.object({ pedido_id: z.string() });

/** Corpo de `POST /quota`: valida o que a tela monta antes de enviar. */
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe uma data válida.');

const eventInput = z
  .object({
    data: isoDate,
    valor_total: z.number().positive('O valor total precisa ser maior que zero.').optional(),
    valor_por_cota: z.number().positive('O valor por cota precisa ser maior que zero.').optional(),
    fator: z.number().positive('O fator precisa ser maior que zero.').optional(),
  })
  .refine(
    (event) =>
      event.valor_total !== undefined ||
      event.valor_por_cota !== undefined ||
      event.fator !== undefined,
    'Informe o valor ou o fator do evento.'
  );

export const createBodySchema = z.object({
  classe_id: z.string().min(1, 'Escolha a subclasse.'),
  tipo: z.enum(EVENT_TYPE_IDS),
  eventos: z
    .array(eventInput)
    .min(1, 'Informe pelo menos um evento.')
    .max(1000, 'No máximo 1.000 eventos por pedido.'),
  nota: z.string().trim().min(1).optional(),
  motivo: z.string().trim().min(10, 'Informe a origem do evento, com pelo menos 10 caracteres.'),
});
export type CreateBody = z.infer<typeof createBodySchema>;

/** Corpo de `PUT /quota/:id`: só o que mudou, mais o motivo. */
export const editBodySchema = z.object({
  data: isoDate.optional(),
  valor_total: z.number().positive('O valor total precisa ser maior que zero.').optional(),
  valor_por_cota: z.number().positive('O valor por cota precisa ser maior que zero.').optional(),
  fator: z.number().positive('O fator precisa ser maior que zero.').optional(),
  nota: z.string().trim().nullable().optional(),
  motivo: z.string().trim().min(10, 'Informe o motivo, com pelo menos 10 caracteres.'),
});
export type EditBody = z.infer<typeof editBodySchema>;

export const annulFormSchema = z.object({
  motivo: z.string().trim().min(10, 'Informe o motivo, com pelo menos 10 caracteres.'),
});
