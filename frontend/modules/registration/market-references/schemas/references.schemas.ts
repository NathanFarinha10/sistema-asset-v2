import { z } from 'zod';

/** Respostas de `/registration/market/references`, `/series/:id/points` e `/calendar`. */

export const SERIES_TYPES = ['taxa_diaria', 'inflacao_mensal', 'indice_nivel'] as const;
export const SERIES_CATEGORIES = ['juros', 'inflacao', 'cambio', 'imobiliario'] as const;
export const HOLIDAY_PLACES = ['nacional', 'b3', 'sao_paulo'] as const;

export type SeriesType = (typeof SERIES_TYPES)[number];
export type SeriesCategory = (typeof SERIES_CATEGORIES)[number];
export type HolidayPlace = (typeof HOLIDAY_PLACES)[number];

const referenceSeries = z.object({
  id: z.string(),
  codigo: z.string(),
  nome: z.string(),
  tipo: z.enum(SERIES_TYPES),
  categoria: z.string(),
  unidade: z.string(),
  fonte: z.string(),
  numero_sgs: z.string().transform(Number),
  origem: z.enum(['catalogo', 'manual']),
  ativa: z.boolean(),
  encerrada_em: z.string().nullable(),
  pontos: z.number(),
  primeiro: z.string().nullable(),
  ultimo: z.object({ data: z.string(), valor: z.number(), corrigido: z.boolean() }).nullable(),
  correcoes: z.number(),
  pedidos_pendentes: z.number(),
  atrasada: z.boolean(),
});
export type ReferenceSeries = z.infer<typeof referenceSeries>;

export const referencesResponseSchema = z.object({
  referencias: z.object({
    data: z.string(),
    series: z.array(referenceSeries),
    curva: z.object({
      fonte: z.string(),
      dias: z.number(),
      primeira: z.string().nullable(),
      ultima: z.string().nullable(),
      vertices: z.number(),
      coletada_em: z.string().nullable(),
    }),
    focus: z.array(
      z.object({
        indicador: z.string(),
        unidade: z.string(),
        linhas: z.number(),
        primeira: z.string().nullable(),
        ultima: z.string().nullable(),
      })
    ),
    convencoes: z.array(
      z.object({
        id: z.string(),
        nome: z.string(),
        regra: z.string(),
        onde: z.string(),
        em_uso: z.boolean(),
      })
    ),
    ultima_coleta: z
      .object({
        iniciada_em: z.string(),
        terminada_em: z.string().nullable(),
        gatilho: z.string(),
      })
      .nullable(),
  }),
});
export type References = z.infer<typeof referencesResponseSchema>['referencias'];

export const seriesPointsResponseSchema = z.object({
  serie: z.object({ id: z.string(), codigo: z.string(), nome: z.string(), unidade: z.string() }),
  pontos: z.array(
    z.object({
      data: z.string(),
      valor: z.number(),
      da_fonte: z.number().nullable(),
      correcao: z
        .object({
          motivo: z.string(),
          valor_anterior: z.number().nullable(),
          pedida_por: z.string().nullable(),
          aprovada_por: z.string().nullable(),
          em: z.string(),
        })
        .nullable(),
    })
  ),
  aguardando_aprovacao: z.array(z.object({ data: z.string(), pedido_id: z.string() })),
});
export type SeriesPoints = z.infer<typeof seriesPointsResponseSchema>;
export type SeriesPoint = SeriesPoints['pontos'][number];

export const createdSeriesSchema = z.object({
  id: z.string(),
  pontos: z.number(),
  ultimo_dia: z.string().nullable(),
});
export type CreatedSeries = z.infer<typeof createdSeriesSchema>;

export const correctionRequestedSchema = z.object({ pedido_id: z.string() });

export const calendarResponseSchema = z.object({
  calendario: z.object({
    ano: z.number(),
    dias_uteis: z.number(),
    pracas: z.array(
      z.object({
        id: z.enum(HOLIDAY_PLACES),
        nome: z.string(),
        uso: z.string(),
        conta: z.boolean(),
      })
    ),
    feriados: z.array(
      z.object({
        id: z.string().nullable(),
        data: z.string(),
        nome: z.string(),
        praca: z.string(),
        origem: z.enum(['anbima', 'lancado']),
        fim_de_semana: z.boolean(),
        lancado_por: z.string().nullable(),
        lancado_em: z.string().nullable(),
      })
    ),
  }),
});
export type Calendar = z.infer<typeof calendarResponseSchema>['calendario'];
export type Holiday = Calendar['feriados'][number];

/** Formulários: a borda valida antes de chamar a API. */
export const newSeriesFormSchema = z.object({
  codigo: z.string().trim().min(2, 'Informe o código da série.'),
  nome: z.string().trim().min(2, 'Informe o nome da série.'),
  tipo: z.enum(SERIES_TYPES),
  numero_sgs: z.coerce
    .number({ message: 'Informe o número da série no SGS.' })
    .int('O número no SGS é inteiro.')
    .positive('O número no SGS é maior que zero.')
    .transform(String),
  unidade: z.string().trim().min(1, 'Informe a unidade.'),
  categoria: z.enum(SERIES_CATEGORIES),
});
export type NewSeriesInput = z.infer<typeof newSeriesFormSchema>;

export const correctionFormSchema = z.object({
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data do ponto.'),
  valor: z.number({ message: 'Informe o valor que passa a valer.' }),
  motivo: z.string().trim().min(10, 'O motivo precisa de pelo menos 10 caracteres.'),
});
export type CorrectionInput = z.infer<typeof correctionFormSchema>;

export const holidayFormSchema = z.object({
  praca: z.enum(HOLIDAY_PLACES),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data do feriado.'),
  nome: z.string().trim().min(2, 'Informe o nome do feriado.'),
});
export type HolidayInput = z.infer<typeof holidayFormSchema>;
