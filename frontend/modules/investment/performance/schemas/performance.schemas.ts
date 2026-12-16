import { z } from 'zod';

/** Respostas e corpos de `/investment/performance` (retorno por janela e benchmark). */

export const WINDOW_IDS = ['dia', 'mes', 'ano', '12m', '24m', '36m', 'inicio'] as const;
export type WindowId = (typeof WINDOW_IDS)[number];
const windowId = z.enum(WINDOW_IDS);

export const BENCHMARK_TYPES = ['indice', 'percentual', 'spread'] as const;
export type BenchmarkType = (typeof BENCHMARK_TYPES)[number];
const benchmarkType = z.enum(BENCHMARK_TYPES);

const INDEX_KINDS = ['taxa_diaria', 'inflacao_mensal', 'indice_nivel'] as const;

const metric = z.object({
  id: z.string(),
  nome: z.string(),
  definicao: z.string(),
  formula: z.string(),
  selo: z.string(),
});
export type PerformanceMetric = z.infer<typeof metric>;

const comparison = z
  .object({
    de: z.string(),
    ate: z.string(),
    recortada_inicio: z.boolean(),
    recortada_fim: z.boolean(),
    retorno_no_trecho: z.number(),
    benchmark: z.number().nullable(),
    excesso_pp: z.number().nullable(),
    pct_do_benchmark: z.number().nullable(),
  })
  .nullable();
export type Comparison = z.infer<typeof comparison>;

const performanceWindow = z.object({
  janela: windowId,
  nome: z.string(),
  fronteira: z.string().nullable(),
  base: z.string(),
  cota_base: z.number(),
  fim: z.string(),
  cota_fim: z.number(),
  retorno: z.number(),
  parcial: z.boolean(),
  comparacao: comparison,
});
export type PerformanceWindow = z.infer<typeof performanceWindow>;

const benchmark = z
  .object({
    id: z.string().nullable(),
    nome: z.string(),
    tipo: benchmarkType,
    indice: z.string(),
    provisorio: z.boolean(),
    vigente_desde: z.string().nullable(),
    origem: z.string().nullable(),
  })
  .nullable();
export type Benchmark = z.infer<typeof benchmark>;

const rankingClass = z.object({
  classe_id: z.string(),
  classe: z.string(),
  encerrada: z.boolean(),
  fundo_id: z.string(),
  fundo: z.string(),
  data_de_referencia: z.string().nullable(),
  primeira_carteira: z.string().nullable(),
  carteiras: z.number(),
  benchmark,
  janelas: z.array(performanceWindow),
  eventos_fora_do_ajuste: z.number(),
  candidatos_a_evento: z.number(),
});
export type RankingClass = z.infer<typeof rankingClass>;

export const rankingResponseSchema = z.object({
  performance: z.object({
    versao: z.string(),
    data: z.string().nullable(),
    datas_de_referencia: z.array(z.string()),
    janelas: z.array(z.object({ id: windowId, nome: z.string() })),
    metricas: z.array(metric),
    classes: z.array(rankingClass),
  }),
});
export type Ranking = z.infer<typeof rankingResponseSchema>['performance'];

const dayReturn = z.object({ data: z.string(), retorno: z.number() });
export type DayReturn = z.infer<typeof dayReturn>;

const wholeSeries = z.object({
  de: z.string(),
  ate: z.string(),
  carteiras: z.number(),
  dias_uteis: z.number(),
  retorno: z.number(),
  anualizado: z.number().nullable(),
  volatilidade: z.number(),
  drawdown_maximo: z.number(),
  drawdown_pico: z.string().nullable(),
  drawdown_vale: z.string().nullable(),
  drawdown_recuperacao: z.string().nullable(),
  dias_positivos: z.number(),
  dias_negativos: z.number(),
  melhores_dias: z.array(dayReturn),
  piores_dias: z.array(dayReturn),
  comparacao: comparison,
});
export type WholeSeries = z.infer<typeof wholeSeries>;

const monthlyRow = z.object({
  mes: z.string(),
  de: z.string(),
  ate: z.string(),
  retorno: z.number(),
  benchmark: z.number().nullable(),
  primeiro_mes_parcial: z.boolean(),
  mes_incompleto: z.boolean(),
});
export type MonthlyRow = z.infer<typeof monthlyRow>;

const seriesPoint = z.object({
  data: z.string(),
  cota_ajustada: z.number(),
  cota_do_arquivo: z.number().nullable(),
  retorno_no_dia: z.number().nullable(),
  acumulado: z.number(),
  drawdown: z.number(),
  benchmark_acumulado: z.number().nullable(),
});
export type SeriesPoint = z.infer<typeof seriesPoint>;

const gap = z.object({
  ultima_antes: z.string(),
  primeira_depois: z.string(),
  dias_corridos: z.number(),
  variacao_da_cota: z.number(),
});
export type SeriesGap = z.infer<typeof gap>;

const outsideAdjustment = z.object({ data: z.string(), tipo: z.string(), motivo: z.string() });
export type OutsideAdjustment = z.infer<typeof outsideAdjustment>;

export const classResponseSchema = z.object({
  classe: z.object({
    versao: z.string(),
    classe_id: z.string(),
    classe: z.string(),
    encerrada: z.boolean(),
    fundo_id: z.string(),
    fundo: z.string(),
    data: z.string().nullable(),
    data_de_referencia: z.string().nullable(),
    benchmark,
    cobertura_do_benchmark: z.object({ de: z.string().nullable(), ate: z.string().nullable() }),
    metricas: z.array(metric),
    serie_inteira: wholeSeries,
    janelas: z.array(performanceWindow),
    mensal: z.array(monthlyRow),
    pontos: z.array(seriesPoint),
    avisos: z.object({
      lacunas: z.array(gap),
      eventos_fora_do_ajuste: z.array(outsideAdjustment),
      eventos_aplicados: z.number(),
      candidatos_a_evento: z.number(),
    }),
  }),
});
export type ClassPerformance = z.infer<typeof classResponseSchema>['classe'];

const indexOption = z.object({
  codigo: z.string(),
  nome: z.string(),
  tipo: z.enum(INDEX_KINDS),
});
export type IndexOption = z.infer<typeof indexOption>;

const catalogClass = z.object({
  classe_id: z.string(),
  classe: z.string(),
  fundo: z.string(),
});
export type CatalogClass = z.infer<typeof catalogClass>;

const benchmarkRow = z.object({
  id: z.string(),
  classe_id: z.string(),
  classe: z.string().nullable(),
  fundo: z.string().nullable(),
  nome: z.string(),
  tipo: benchmarkType,
  indice: z.string(),
  percentual: z.number().nullable(),
  spread: z.number().nullable(),
  vigente_desde: z.string(),
  vigente_ate: z.string().nullable(),
  origem: z.string(),
  cadastrado_por: z.string().nullable(),
  cadastrado_em: z.string(),
});
export type BenchmarkRow = z.infer<typeof benchmarkRow>;

export const benchmarksResponseSchema = z.object({
  tipos: z.array(z.object({ id: z.string(), nome: z.string() })),
  indices: z.array(indexOption),
  classes: z.array(catalogClass),
  benchmarks: z.array(benchmarkRow),
});
export type BenchmarksCatalog = z.infer<typeof benchmarksResponseSchema>;

export const createBenchmarkBodySchema = z.object({
  classe_id: z.string().min(1, 'Escolha a subclasse.'),
  tipo: benchmarkType,
  indice: z.string().min(1, 'Escolha o índice.'),
  percentual: z.number().positive('O percentual precisa ser maior que zero.').optional(),
  spread: z.number().optional(),
  vigente_desde: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data de início da vigência.'),
  origem: z.string().trim().min(5, 'Informe a origem, com pelo menos 5 caracteres.'),
});
export type CreateBenchmarkBody = z.infer<typeof createBenchmarkBodySchema>;

export const createBenchmarkResponseSchema = z.object({ id: z.string() });
