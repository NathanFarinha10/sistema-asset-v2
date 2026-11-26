import { z } from 'zod';

/** Resposta de `/registration/market/overview`, validada na borda. */

const point = z.object({ data: z.string(), valor: z.number() }).nullable();

const curveSchema = z
  .object({
    data: z.string(),
    vertices: z.array(
      z.object({
        dias_uteis: z.number(),
        anos: z.number(),
        prefixada: z.number().nullable(),
        real: z.number().nullable(),
        implicita: z.number().nullable(),
      })
    ),
  })
  .nullable();
export type Curve = NonNullable<z.infer<typeof curveSchema>>;

export const marketResponseSchema = z.object({
  mercado: z.object({
    data: z.string(),
    versao: z.string(),
    series: z.array(
      z.object({
        codigo: z.string(),
        nome: z.string(),
        tipo: z.enum(['taxa_diaria', 'inflacao_mensal', 'indice_nivel']),
        categoria: z.string(),
        unidade: z.string(),
        fonte: z.string(),
        ultimo: point,
        anterior: point,
        anualizada: z.number().nullable(),
        variacao: z.number().nullable(),
        em_pontos: z.boolean(),
        doze_meses: z.number().nullable(),
        no_ano: z.number().nullable(),
        atrasada: z.boolean(),
      })
    ),
    focus: z.array(
      z.object({
        indicador: z.string(),
        unidade: z.string(),
        pesquisa: z.string(),
        pesquisa_anterior: z.string().nullable(),
        anos: z.array(
          z.object({ ano: z.number(), mediana: z.number(), anterior: z.number().nullable() })
        ),
      })
    ),
    curva: curveSchema,
    juro_real_esperado: z
      .object({
        valor: z.number(),
        selic_meta: z.number(),
        ipca_esperado: z.number(),
        pesquisa: z.string(),
      })
      .nullable(),
    metricas: z.array(
      z.object({ id: z.string(), nome: z.string(), definicao: z.string(), selo: z.string() })
    ),
    coletas: z.array(
      z.object({
        id: z.string(),
        gatilho: z.string(),
        iniciada_em: z.string(),
        terminada_em: z.string().nullable(),
        resultados: z.array(
          z.object({
            item: z.string(),
            ok: z.boolean(),
            added: z.number(),
            revisions: z
              .array(z.object({ date: z.string(), stored: z.number(), source: z.number() }))
              .optional(),
            lastDate: z.string().nullable().optional(),
            error: z.string().optional(),
          })
        ),
      })
    ),
  }),
});
const historyPoints = z.array(z.object({ data: z.string(), valor: z.number() }));

/** Resposta de `/registration/market/history`: as séries de juros e de inflação, prontas. */
export const marketHistoryResponseSchema = z.object({
  historico: z.object({
    data: z.string(),
    meses: z.number(),
    pesquisa_focus: z.string().nullable(),
    juros: z.object({
      selic_meta: historyPoints,
      cdi_12m: historyPoints,
      selic_focus: historyPoints,
    }),
    inflacao: z.object({
      ipca_12m: historyPoints,
      igpm_12m: historyPoints,
      incc_12m: historyPoints,
      ipca_focus: historyPoints,
      igpm_focus: historyPoints,
    }),
    juro_real: z.object({ esperado: historyPoints, realizado: historyPoints }),
    cambio: z.object({ dolar: historyPoints, euro: historyPoints, dolar_focus: historyPoints }),
  }),
});
/** Resposta de `/registration/market/monthly`: a variação mensal de cada índice, pronta. */
export const marketMonthlyResponseSchema = z.object({
  mensal: z.object({
    data: z.string(),
    indices: z.array(
      z.object({
        codigo: z.string(),
        nome: z.string(),
        meses: z.array(
          z.object({
            mes: z.string(),
            valor: z.number(),
            parcial: z.boolean(),
            ate: z.string().nullable(),
          })
        ),
        anos: z.array(
          z.object({
            ano: z.number(),
            valor: z.number(),
            meses: z.number(),
            parcial: z.boolean(),
          })
        ),
      })
    ),
  }),
});
export type MarketMonthly = z.infer<typeof marketMonthlyResponseSchema>['mensal'];
export type MonthlyIndex = MarketMonthly['indices'][number];

export type MarketHistory = z.infer<typeof marketHistoryResponseSchema>['historico'];
export type HistoryPoint = MarketHistory['juros']['selic_meta'][number];

export type MarketOverview = z.infer<typeof marketResponseSchema>['mercado'];
export type MarketSeries = MarketOverview['series'][number];
