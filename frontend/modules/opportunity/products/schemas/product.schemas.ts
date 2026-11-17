import { z } from 'zod';

/**
 * Oportunidades › Novos Produtos (`/opportunity/products`). As premissas são o contrato da API;
 * o resultado vem do motor de viabilidade, e a tela só o mostra (ADR 0008).
 */

export const CLASS_KINDS = ['senior', 'mezanino', 'subordinada', 'unica'] as const;
export const BENCHMARKS = ['CDI', 'IPCA', 'PRE'] as const;
export const ASSET_YIELDS = ['cdi_mais', 'ipca_mais', 'pre'] as const;

export const premissasSchema = z.object({
  tipo: z.enum(['FIDC', 'FII']),
  horizonte_meses: z.number().int().min(1).max(360),
  data_inicio: z.string(),
  classes: z.array(
    z.object({
      id: z.string(),
      nome: z.string(),
      tipo: z.enum(CLASS_KINDS),
      indice: z.enum(BENCHMARKS),
      spread: z.number(),
      capital_inicial: z.number(),
      captacao_mensal: z.number(),
      meses_de_captacao: z.number(),
    })
  ),
  cdi_aa: z.number(),
  ipca_aa: z.number(),
  ativos: z.array(
    z.object({
      id: z.string(),
      nome: z.string(),
      peso: z.number(),
      rendimento: z.enum(ASSET_YIELDS),
      spread: z.number(),
      perda_aa: z.number(),
    })
  ),
  alocacao_pct: z.number(),
  caixa_pct_cdi: z.number(),
  valorizacao_aa: z.number(),
  taxa_administracao_aa: z.number(),
  taxa_gestao_aa: z.number(),
  taxa_custodia_aa: z.number(),
  taxa_performance_pct: z.number(),
  indice_performance: z.enum(['CDI', 'IPCA', 'PRE', 'nenhum']),
  custo_auditoria_mes: z.number(),
  custo_outros_mes: z.number(),
  custo_estruturacao: z.number(),
  distribui_mensalmente: z.boolean(),
  percentual_distribuido: z.number(),
});
export type Premissas = z.infer<typeof premissasSchema>;

export const summarySchema = z.object({
  metodologia: z.string(),
  pl_final: z.number(),
  total_captado: z.number(),
  total_distribuido: z.number(),
  retorno_acumulado: z.number(),
  retorno_aa: z.number(),
  indice: z.string(),
  indice_acumulado: z.number(),
  retorno_sobre_indice: z.number(),
  subordinacao_final_pct: z.number(),
  tir_fundo_aa: z.number(),
  classes: z.array(
    z.object({
      id: z.string(),
      nome: z.string(),
      tipo: z.string(),
      indice: z.string(),
      spread_meta: z.number(),
      cota_final: z.number(),
      retorno_acumulado: z.number(),
      retorno_aa: z.number(),
      indice_aa: z.number(),
      spread_realizado: z.number(),
      tir_aa: z.number(),
    })
  ),
});
export type ProjectionSummary = z.infer<typeof summarySchema>;

export const projectionSchema = z.object({
  resumo: summarySchema,
  dre_do_horizonte: z.record(z.string(), z.number()),
  meses: z.array(
    z.object({
      mes: z.number(),
      data: z.string(),
      captacao: z.number(),
      resultado: z.number(),
      distribuicoes: z.number(),
      pl: z.number(),
      subordinacao_pct: z.number(),
      indice_fundo: z.number(),
      indice_comparacao: z.number(),
      classes: z.array(
        z.object({ id: z.string(), pl: z.number(), cota: z.number(), resultado: z.number() })
      ),
    })
  ),
});
export type Projection = z.infer<typeof projectionSchema>;

export const methodologySchema = z.object({
  id: z.string(),
  atual: z.boolean(),
  descricao: z.string(),
});
export type Methodology = z.infer<typeof methodologySchema>;

export const simulationListSchema = z.object({
  metodologias: z.array(methodologySchema),
  simulacoes: z.array(
    z.object({
      id: z.string(),
      nome: z.string(),
      tipo: z.enum(['FIDC', 'FII']),
      criada_em: z.string(),
      criada_por: z.string().nullable(),
      arquivada: z.boolean(),
      origem: z.enum(['sistema_anterior', 'plataforma']),
      versao: z.number().nullable(),
      alterada_em: z.string().nullable(),
      resumo: summarySchema.nullable(),
    })
  ),
});
export type SimulationList = z.infer<typeof simulationListSchema>;
export type SimulationListItem = SimulationList['simulacoes'][number];

export const simulationDetailSchema = z.object({
  simulacao: z.object({
    id: z.string(),
    nome: z.string(),
    tipo: z.enum(['FIDC', 'FII']),
    criada_em: z.string(),
    criada_por: z.string().nullable(),
    arquivada: z.boolean(),
    origem: z.enum(['sistema_anterior', 'plataforma']),
    versoes: z.array(
      z.object({
        numero: z.number(),
        metodologia: z.string(),
        nota: z.string().nullable(),
        gravada_por: z.string().nullable(),
        gravada_em: z.string(),
        resumo: summarySchema,
      })
    ),
    versao: z.number(),
    metodologia: z.string(),
    premissas: premissasSchema,
    projecao: projectionSchema,
  }),
});
export type SimulationDetail = z.infer<typeof simulationDetailSchema>['simulacao'];
