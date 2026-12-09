import { z } from 'zod';

/** Respostas e formulários de `/investment/risk` (pacote controle). Todo `_pct` vem em %. */

const option = z.object({ id: z.string(), nome: z.string() });
export type Option = z.infer<typeof option>;

const metric = z.object({
  id: z.string(),
  nome: z.string(),
  definicao: z.string().nullish(),
  selo: z.string(),
});
export type RiskMetric = z.infer<typeof metric>;

const portfolioRead = z.object({
  classe_id: z.string(),
  classe: z.string().nullish(),
  carteira_id: z.string(),
  data: z.string(),
  fonte: z.string(),
  pl: z.number().nullish(),
  linhas: z.number().nullish(),
});
export type PortfolioRead = z.infer<typeof portfolioRead>;

const marketClass = z.object({
  classe_id: z.string(),
  classe: z.string().nullish(),
  janela: z.object({ de: z.string().nullish(), ate: z.string().nullish() }).nullish(),
  observacoes: z.number().nullish(),
  lacunas_fora: z.number().nullish(),
  calculado: z.boolean().default(false),
  nota: z.string().nullish(),
  vol_diaria_pct: z.number().nullish(),
  vol_anual_pct: z.number().nullish(),
  var_hist_95_pct: z.number().nullish(),
  var_hist_99_pct: z.number().nullish(),
  var_param_95_pct: z.number().nullish(),
  var_param_99_pct: z.number().nullish(),
  cvar_95_pct: z.number().nullish(),
  var_hist_95_brl: z.number().nullish(),
  pior_dia: z.object({ data: z.string(), retorno_pct: z.number() }).nullish(),
  drawdown_max_pct: z.number().nullish(),
});
export type MarketClass = z.infer<typeof marketClass>;

const topIssuer = z.object({
  nome: z.string(),
  valor: z.number().nullish(),
  pct_pl: z.number().nullish(),
});
export type TopIssuer = z.infer<typeof topIssuer>;

const withoutIssuer = z.object({ quantidade: z.number().nullish(), valor: z.number().nullish() });

const concentration = z.object({
  hhi_emissor: z.number().nullish(),
  emissores_efetivos: z.number().nullish(),
  maior_emissor_pct: z.number().nullish(),
  top5_pct: z.number().nullish(),
  top10_pct: z.number().nullish(),
  hhi_segmento: z.number().nullish(),
  hhi_indexador: z.number().nullish(),
  maiores_emissores: z.array(topIssuer).default([]),
  sem_emissor: withoutIssuer.nullish(),
});
export type Concentration = z.infer<typeof concentration>;

const exposureLine = z.object({
  segmento: z.string().nullish(),
  classe_ativo: z.string().nullish(),
  nome: z.string(),
  valor: z.number().nullish(),
  pct_pl: z.number().nullish(),
});
export type ExposureLine = z.infer<typeof exposureLine>;

const exposure = z.object({
  bruta: z.number().nullish(),
  bruta_pct_pl: z.number().nullish(),
  por_segmento: z.array(exposureLine).default([]),
  // Execuções gravadas antes da mudança não trazem `por_classe_ativo`.
  por_classe_ativo: z.array(exposureLine).default([]),
});
export type Exposure = z.infer<typeof exposure>;

const stressByCategory = z.object({
  categoria: z.string(),
  categoria_nome: z.string().nullish(),
  choque_pct: z.number().nullish(),
  valor: z.number().nullish(),
  resultado: z.number().nullish(),
});
const stressByAssetClass = z.object({
  classe_ativo: z.string(),
  classe_ativo_nome: z.string().nullish(),
  valor: z.number().nullish(),
  resultado: z.number().nullish(),
});
const stressLoss = z.object({
  chave: z.string(),
  nome: z.string(),
  categoria: z.string().nullish(),
  valor: z.number().nullish(),
  resultado: z.number().nullish(),
});

const stress = z.object({
  cenario_id: z.string(),
  cenario: z.string(),
  resultado: z.number().nullish(),
  resultado_pct_pl: z.number().nullish(),
  por_categoria: z.array(stressByCategory).default([]),
  por_classe_ativo: z.array(stressByAssetClass).default([]),
  maiores_perdas: z.array(stressLoss).default([]),
  sem_choque: z.object({ valor: z.number().nullish(), pct_pl: z.number().nullish() }).nullish(),
});
export type StressResult = z.infer<typeof stress>;
export type StressByCategory = z.infer<typeof stressByCategory>;
export type StressByAssetClass = z.infer<typeof stressByAssetClass>;
export type StressLoss = z.infer<typeof stressLoss>;

const warning = z.object({ tipo: z.string(), texto: z.string() });
export type RiskWarning = z.infer<typeof warning>;

const result = z.object({
  carteiras: z.array(portfolioRead).default([]),
  mercado: z.array(marketClass).default([]),
  concentracao: concentration.nullish(),
  exposicao: exposure.nullish(),
  stress: z.array(stress).default([]),
  avisos: z.array(warning).default([]),
});
export type RiskResult = z.infer<typeof result>;

const liquiditySnapshot = z.object({
  data_da_carteira: z.string().nullish(),
  em: z.string().nullish(),
  caixa_de_hoje: z.number().nullish(),
  d30_pct_pl: z.number().nullish(),
  iliquido_pct_ativos: z.number().nullish(),
  cobertura: z.string().default('nao_avaliada'),
  cobertura_razao: z.string().nullish(),
  sob_pressao: z.boolean().nullish(),
});
export type LiquiditySnapshot = z.infer<typeof liquiditySnapshot>;

const run = z.object({
  id: z.string(),
  data: z.string().nullish(),
  data_da_carteira: z.string().nullish(),
  em: z.string().nullish(),
  pl: z.number().nullish(),
  resultado: result,
});
export type RiskRun = z.infer<typeof run>;

const fundRow = z.object({
  fundo_id: z.string(),
  fundo: z.string(),
  ultima_execucao: run.nullish(),
  liquidez: liquiditySnapshot.nullish(),
});
export type FundRow = z.infer<typeof fundRow>;

const houseAssetClass = z.object({
  classe_ativo: z.string(),
  classe_ativo_nome: z.string().nullish(),
  resultado: z.number().nullish(),
});
export type HouseAssetClass = z.infer<typeof houseAssetClass>;

const house = z.object({
  cenario_id: z.string(),
  cenario: z.string(),
  fundos: z.number().default(0),
  resultado: z.number().nullish(),
  resultado_pct_pl: z.number().nullish(),
  por_classe_ativo: z.array(houseAssetClass).default([]),
});
export type HouseScenario = z.infer<typeof house>;

const overview = z.object({
  versao: z.string().nullish(),
  janela_dias_uteis: z.number().default(252),
  minimo_de_observacoes: z.number().default(60),
  lacuna_maxima_dias_uteis: z.number().default(5),
  categorias: z.array(option).default([]),
  metricas: z.array(metric).default([]),
  fundos: z.array(fundRow).default([]),
  casa: z.array(house).default([]),
});
export type RiskOverview = z.infer<typeof overview>;

export const overviewResponseSchema = z.object({ risco: overview });

const detailedRun = run.extend({ parametros: z.record(z.string(), z.unknown()).nullish() });

const fundDetail = z.object({
  fundo_id: z.string(),
  fundo: z.string(),
  classes: z.array(option).default([]),
  ultima_execucao: detailedRun.nullish(),
  liquidez: liquiditySnapshot.nullish(),
});
export type FundDetailData = z.infer<typeof fundDetail>;

export const fundDetailResponseSchema = z.object({ fundo: fundDetail });

export const runResultSchema = z.object({
  data: z.string().nullish(),
  avaliados: z.number().default(0),
  sem_carteira: z.number().default(0),
  cenarios: z.number().default(0),
});
export type RunResult = z.infer<typeof runResultSchema>;

const scenarioShock = z.object({
  categoria: z.string(),
  categoria_nome: z.string().nullish(),
  choque_pct: z.number(),
});
export type ScenarioShock = z.infer<typeof scenarioShock>;

const scenario = z.object({
  id: z.string(),
  nome: z.string(),
  descricao: z.string().nullish(),
  choques: z.array(scenarioShock).default([]),
  dono: z.string().nullish(),
  vigencia_desde: z.string(),
  vigencia_ate: z.string().nullish(),
  criado_por: z.string().nullish(),
  encerrado_por: z.string().nullish(),
});
export type Scenario = z.infer<typeof scenario>;

export const scenariosResponseSchema = z.object({ cenarios: z.array(scenario).default([]) });

export const createdResponseSchema = z.object({ id: z.string() });

/** Formulários: a pessoa digita, o Zod valida antes de a chamada sair. */

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe uma data válida.');

export const SHOCK_MIN = -100;
export const SHOCK_MAX = 1000;

export const shockSchema = z
  .number('O choque precisa ser um número.')
  .min(SHOCK_MIN, 'O choque vai de −100% a 1.000%.')
  .max(SHOCK_MAX, 'O choque vai de −100% a 1.000%.');

const AT_LEAST_ONE = 'Informe o choque de ao menos uma categoria.';
const hasShock = (shocks: Record<string, number>) => Object.keys(shocks).length > 0;
const shocksSchema = z.record(z.string(), shockSchema).refine(hasShock, AT_LEAST_ONE);

export const scenarioBodySchema = z.object({
  nome: z.string().trim().min(3, 'Dê um nome ao cenário (ao menos 3 caracteres).'),
  descricao: z.string().trim().min(10, 'Descreva o cenário em pelo menos 10 caracteres.'),
  choques: shocksSchema,
  dono: z.string().trim().min(3, 'Diga quem responde pelos números (ao menos 3 caracteres).'),
  vigencia_desde: isoDate,
});
export type ScenarioBody = z.infer<typeof scenarioBodySchema>;

export const endScenarioFormSchema = z.object({ ate: isoDate });
