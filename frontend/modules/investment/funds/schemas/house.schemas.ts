import { z } from 'zod';

/** Resposta de `/investment/funds/house` (Big Numbers), validada na borda. */

const bucketSchema = z.object({
  chave: z.string(),
  nome: z.string(),
  valor: z.number(),
  quantidade: z.number(),
  pct: z.number(),
});
export type Bucket = z.infer<typeof bucketSchema>;

const comparisonSchema = z.object({
  aum: z.number().nullable(),
  variacao: z.number().nullable(),
  variacao_pct: z.number().nullable(),
});
export type Comparison = z.infer<typeof comparisonSchema>;

export const metricRefSchema = z.object({
  id: z.string(),
  nome: z.string(),
  definicao: z.string(),
  selo: z.enum(['oficial', 'gerencial', 'estimado', 'manual']),
});
export type MetricRef = z.infer<typeof metricRefSchema>;

export const houseResponseSchema = z.object({
  visao: z
    .object({
      data: z.string(),
      primeira_data: z.string(),
      ultima_data: z.string(),
      conhecido_em: z.string(),
      versao: z.string(),
      gestora: z.string().nullable(),
      gestoras: z.array(
        z.object({
          chave: z.string(),
          nome: z.string(),
          cnpj: z.string().nullable(),
          fundos: z.number(),
          aum: z.number(),
          por_nome: z.array(z.string()),
        })
      ),
      aum_bruto: z.number(),
      fundos: z.number(),
      classes: z.number(),
      janela: z.object({ de: z.string().nullable(), ate: z.string().nullable() }),
      comparacao: z.object({
        dias_30: comparisonSchema,
        fim_do_ano: comparisonSchema,
        meses_12: comparisonSchema,
      }),
      por_gestora: z.array(bucketSchema),
      por_tipo: z.array(bucketSchema),
      por_administrador: z.array(bucketSchema),
      receita_gestao: z.object({
        anual: z.number(),
        aum_com_taxa: z.number(),
        aum_sem_taxa: z.number(),
        taxa_media_aa: z.number().nullable(),
        cobertura_pct: z.number().nullable(),
      }),
      captacao_mensal: z.array(
        z.object({
          mes: z.string(),
          entradas: z.number(),
          saidas: z.number(),
          liquida: z.number(),
        })
      ),
      captacao_12_meses: z.object({
        entradas: z.number(),
        saidas: z.number(),
        liquida: z.number(),
        fundos: z.number(),
        fundos_com_lancamento: z.number(),
        fundos_abertos: z.number(),
        fundos_fechados: z.number(),
        fundos_sem_condominio: z.number(),
      }),
      carteiras: z.array(
        z.object({
          fundo_id: z.string(),
          fundo_nome: z.string(),
          classe_id: z.string(),
          classe_nome: z.string().nullable(),
          data: z.string(),
          fonte: z.string(),
          pl: z.number(),
          dias_uteis: z.number(),
          parada: z.boolean(),
          gestora: z.string().nullable(),
        })
      ),
      fundos_no_aum: z.array(
        z.object({
          fundo_id: z.string(),
          fundo_nome: z.string(),
          gestora: z.string().nullable(),
          classes: z.number(),
          data: z.string(),
          parada: z.boolean(),
          pl: z.number(),
          pct_aum: z.number(),
        })
      ),
      concentracao: z.object({
        maior_fundo: z.object({ nome: z.string(), pct: z.number() }).nullable(),
        tres_maiores_pct: z.number(),
        fundos: z.number(),
      }),
      parada_acima_de_dias_uteis: z.number(),
      maiores_variacoes: z.array(
        z.object({
          fundo_id: z.string(),
          fundo_nome: z.string(),
          classe_nome: z.string().nullable(),
          de: z.string().nullable(),
          ate: z.string(),
          variacao: z.number(),
        })
      ),
      metricas: z.array(metricRefSchema),
    })
    .nullable(),
});
export type HouseOverview = NonNullable<z.infer<typeof houseResponseSchema>['visao']>;

/** Resposta de `/investment/funds/house/evolution`: o AUM mês a mês, total e por gestora. */
export const houseEvolutionResponseSchema = z.object({
  evolucao: z
    .object({
      data: z.string(),
      gestora: z.string().nullable(),
      aum: z.number().nullable(),
      aum_12_meses_antes: z.number().nullable(),
      pontos: z.array(
        z.object({
          data: z.string(),
          aum: z.number().nullable(),
          por_gestora: z.record(z.string(), z.number()),
        })
      ),
      gestoras: z.array(
        z.object({
          chave: z.string(),
          nome: z.string(),
          aum: z.number(),
          aum_12_meses_antes: z.number().nullable(),
          variacao_12_meses_pct: z.number().nullable(),
        })
      ),
    })
    .nullable(),
});
export type AumEvolution = NonNullable<z.infer<typeof houseEvolutionResponseSchema>['evolucao']>;
