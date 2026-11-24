import { z } from 'zod';

/**
 * As respostas de `/investment/underlyings` (lastros de crédito, as CCIs), validadas na borda. A
 * tela lê o resultado do motor (rating, provisão, indicadores) e não refaz a conta (ADR 0008).
 */

const executionStatus = z.object({
  ciclo: z.string(),
  ciclo_rotulo: z.string(),
  etapa: z.string().nullable(),
  etapa_rotulo: z.string(),
  dias_na_etapa: z.number().nullable(),
  meta_dias: z.number().nullable(),
  dias_acima_da_meta: z.number().nullable(),
  fora_do_fluxo: z.string().nullable(),
});

const pillar = z.object({
  id: z.string(),
  nome: z.string(),
  peso: z.number(),
  nota: z.number().nullable(),
  criterios: z.array(
    z.object({ id: z.string(), nome: z.string(), peso: z.number(), nota: z.number().nullable() })
  ),
});

/** O rating e a provisão de uma CCI, como a execução do motor os gravou. */
export const assessmentSchema = z.object({
  ltv: z.number().nullable(),
  rating: z.object({
    nota: z.number().nullable(),
    calculado: z.string().nullable(),
    publicado: z.string().nullable(),
    comite: z.string().nullable(),
    grau: z.string().nullable(),
    cobertura: z.number(),
    preliminar: z.boolean(),
    default_declarado: z.boolean(),
    spread_bps: z.number().nullable(),
    tetos: z.array(z.object({ rating: z.string(), motivo: z.string() })),
    pilares: z.array(pillar),
  }),
  provisao: z.object({
    faixa: z.string(),
    percentual: z.number(),
    dias_usados: z.number(),
    dias_proprios: z.number(),
    valor: z.number(),
    arrastada: z.boolean(),
    efeito_do_arrasto: z.number(),
  }),
  elegivel: z.boolean(),
});
export type CreditAssessment = z.infer<typeof assessmentSchema>;

const runMeta = z.object({
  execucao_id: z.string(),
  data_referencia: z.string(),
  criada_em: z.string(),
  metodologia: z.string(),
  entradas_hash: z.string(),
});

const creditFields = {
  id: z.string(),
  nome: z.string(),
  codigos: z.object({ cetip: z.string().nullable(), servicer: z.string().nullable() }),
  veiculo: z
    .object({
      id: z.string().nullable(),
      nome: z.string(),
      fundo_id: z.string().nullable(),
      fundo_nome: z.string().nullable(),
    })
    .nullable(),
  data_base: z.string(),
  fonte: z.string(),
  devedor: z.string().nullable(),
  saldo_devedor: z.number(),
  valor_garantia: z.number().nullable(),
  valor_inadimplente: z.number().nullable(),
  dias_atraso: z.number().nullable(),
  parcelas_pagas: z.number().nullable(),
  parcelas_total: z.number().nullable(),
  taxa: z.number().nullable(),
  indexador: z.string().nullable(),
  duration: z.number().nullable(),
  vencimento: z.string().nullable(),
  emissao: z.string().nullable(),
  amortizacao: z.string().nullable(),
  campos_corrigidos: z.array(z.string()),
  execucao: executionStatus,
  confirmada_no_arquivo_mais_recente: z.boolean(),
};

export const creditListSchema = z.object({
  totais: z.object({
    ccis: z.number(),
    saldo_devedor: z.number(),
    com_garantia: z.number(),
    valor_garantia: z.number(),
    com_valor_vencido: z.number(),
    valor_inadimplente: z.number(),
    em_execucao: z.number(),
  }),
  execucao: runMeta.nullable(),
  lastros: z.array(z.object({ ...creditFields, avaliacao: assessmentSchema.nullable() })),
});
export type CreditList = z.infer<typeof creditListSchema>;
export type CreditRow = CreditList['lastros'][number];

const collateralSchema = z.object({
  tem_retencao: z.boolean(),
  colateral_inicial: z.number(),
  colateral_retido: z.number(),
  ltv_alvo: z.number(),
  janela_meses: z.number(),
  proxima_reavaliacao: z.string().nullable(),
  necessario: z.number().nullable(),
  excedente: z.number().nullable(),
  ltv_do_imovel: z.number().nullable(),
  ltv_com_colateral: z.number().nullable(),
  ltv_venda_forcada: z.number().nullable(),
  desagio_venda_forcada: z.number().nullable(),
  repasses: z.array(
    z.object({
      id: z.string(),
      data: z.string(),
      valor: z.number(),
      nota: z.string().nullable(),
      saldo: z.number(),
    })
  ),
});
export type CreditCollateral = z.infer<typeof collateralSchema>;

const propertySchema = z.object({
  valor_venda_forcada: z.number().nullable(),
  data_laudo: z.string().nullable(),
  uf: z.string().nullable(),
  localizacao: z.string().nullable(),
  tipologia: z.string().nullable(),
  area_m2: z.number().nullable(),
  pasta_url: z.string().nullable(),
});
export type CreditProperty = z.infer<typeof propertySchema>;

/** Uma decisão de análise na lista vigente e no histórico (o valor depende do tipo). */
const decisionValue = z.union([
  z.number(),
  z.string(),
  z.boolean(),
  z.object({ score: z.number(), justification: z.string().optional() }),
  z.null(),
]);

const decisionsSchema = z.object({
  vigentes: z.array(
    z.object({ tipo: z.string(), criterio: z.string().nullable(), valor: decisionValue })
  ),
  historico: z.array(
    z.object({
      id: z.string(),
      tipo: z.string(),
      criterio: z.string().nullable(),
      valor: decisionValue,
      limpa: z.boolean(),
      motivo: z.string(),
      fonte: z.string(),
      valida_desde: z.string(),
      registrada_em: z.string(),
      substituida_em: z.string().nullable(),
      registrada_por: z.string().nullable(),
      aprovada_por: z.string().nullable(),
    })
  ),
  pedidos_abertos: z.array(
    z.object({ tipo: z.string(), criterio: z.string().nullable(), pedido_id: z.string() })
  ),
});
export type CreditDecisions = z.infer<typeof decisionsSchema>;

export const creditDetailSchema = z.object({
  decisoes: decisionsSchema,
  lastro: z.object({
    ...creditFields,
    valor_emissao: z.number().nullable(),
    finalidade: z.string().nullable(),
    behavior: z.array(z.number()).nullable(),
    detalhes: z.record(z.string(), z.unknown()),
    documento_devedor: z.string().nullable(),
    colateral: collateralSchema,
    imovel: propertySchema,
    fluxo_execucao: z.array(
      z.object({
        etapa: z.string(),
        rotulo: z.string(),
        indice: z.number().nullable(),
        estado: z.enum(['done', 'current', 'pending']),
        desde: z.string().nullable(),
        dias: z.number().nullable(),
        meta_dias: z.number().nullable(),
        acima_da_meta: z.boolean(),
      })
    ),
    marcos_execucao: z.array(
      z.object({
        id: z.string(),
        etapa: z.string(),
        etapa_rotulo: z.string(),
        data: z.string().nullable(),
        nota: z.string().nullable(),
      })
    ),
  }),
  avaliacao: assessmentSchema.extend({ execucao: runMeta }).nullable(),
  identificadores: z.array(z.object({ tipo: z.string(), valor: z.string(), fonte: z.string() })),
  pendencias: z.array(
    z.object({
      id: z.string(),
      tipo: z.string(),
      titulo: z.string(),
      descricao: z.string(),
      prazo: z.string().nullable(),
      situacao: z.string(),
      aberta_em: z.string(),
    })
  ),
  correcoes: z.array(
    z.object({
      campo: z.string(),
      valor: z.union([z.string(), z.number()]),
      motivo: z.string().nullable(),
      fonte: z.string(),
    })
  ),
  historico: z.array(
    z.object({
      id: z.string(),
      data_base: z.string(),
      fonte: z.string(),
      saldo_devedor: z.number(),
      dias_atraso: z.number().nullable(),
      conhecido_desde: z.string(),
      conhecido_ate: z.string().nullable(),
      lote_id: z.string(),
    })
  ),
});
export type CreditDetail = z.infer<typeof creditDetailSchema>;

/** O resumo da carteira na última execução do motor. */
export const latestAssessmentSchema = z.object({
  execucao: z
    .object({
      id: z.string(),
      data_referencia: z.string(),
      criada_em: z.string(),
      metodologia: z.object({ id: z.string(), versao: z.string() }),
      motores: z.record(z.string(), z.string()),
    })
    .nullable(),
  resumo: z
    .object({
      data_base: z.string().nullable(),
      data_base_divergente: z.boolean(),
      indicadores: z.object({
        ccis: z.number(),
        saldo_devedor: z.number(),
        garantia_total: z.number(),
        ltv_da_carteira: z.number().nullable(),
        ltv_das_com_garantia: z.number().nullable(),
        provisao: z.number(),
        provisao_percentual: z.number(),
        saldo_liquido: z.number(),
        saldo_com_atraso_pct: z.number().nullable(),
        saldo_acima_de_90_dias_pct: z.number().nullable(),
        ccis_com_valor_vencido: z.number(),
        valor_inadimplente: z.number(),
        valor_inadimplente_pct: z.number().nullable(),
        duration_media: z.number().nullable(),
        taxa_media: z.number().nullable(),
        elegiveis: z.number(),
        valor_elegivel: z.number(),
        valor_inelegivel: z.number(),
      }),
      provisao: z.object({
        provisao: z.number(),
        provisao_sem_arrasto: z.number(),
        efeito_do_arrasto: z.number(),
        arrastadas: z.number(),
        por_faixa: z.array(
          z.object({
            faixa: z.string(),
            ccis: z.number(),
            saldo_devedor: z.number(),
            provisao: z.number(),
            percentual_efetivo: z.number(),
          })
        ),
      }),
      concentracao_5_maiores_pct: z.number().nullable(),
      distribuicao_de_rating: z.record(z.string(), z.number()),
      ratings_preliminares: z.number(),
    })
    .nullable(),
});
export type LatestAssessment = z.infer<typeof latestAssessmentSchema>;

/** A metodologia vigente: o que a tela mostra de régua e de escala. */
export const methodologySchema = z.object({
  id: z.string(),
  versao: z.string(),
  descricao: z.string().nullable(),
  fonte: z.string(),
  vigente_desde: z.string(),
  cobertura_minima: z.number(),
  elegibilidade: z.object({ atraso_maximo_dias: z.number(), ltv_maximo: z.number() }),
  arrasto_por_veiculo: z.boolean(),
  pilares: z.array(
    z.object({
      id: z.string(),
      nome: z.string(),
      peso: z.number(),
      criterios: z.array(
        z.object({
          id: z.string(),
          nome: z.string(),
          peso: z.number(),
          tipo: z.string(),
          descricao: z.string().nullable(),
          niveis: z.array(z.object({ nota: z.number(), descricao: z.string() })),
        })
      ),
    })
  ),
  bandas: z.array(z.object({ rating: z.string(), rotulo: z.string(), grau: z.string() })),
  regua_de_provisao: z.array(
    z.object({
      id: z.string(),
      de_dias: z.number().nullable(),
      ate_dias: z.number().nullable(),
      rotulo: z.string(),
      percentual: z.number(),
    })
  ),
  reguas_por_veiculo: z.record(
    z.string(),
    z.object({
      sem_provisao: z.boolean(),
      percentuais: z.record(z.string(), z.number()).nullable(),
    })
  ),
});
export type Methodology = z.infer<typeof methodologySchema>;

/** As versões da metodologia, da mais nova para a mais antiga. */
export const methodologyVersionsSchema = z.object({
  versoes: z.array(
    z.object({
      id: z.string(),
      versao: z.string(),
      descricao: z.string().nullable(),
      fonte: z.string(),
      origem_id: z.string().nullable(),
      vigente_desde: z.string(),
      encerrada_em: z.string().nullable(),
      registrada_por: z.string().nullable(),
    })
  ),
});
export type MethodologyVersions = z.infer<typeof methodologyVersionsSchema>;

/** O que a escrita do analista devolve: aplicada na hora, ou aguardando o segundo olho. */
export const decisionResultSchema = z.object({
  aplicada: z.boolean(),
  id: z.string().optional(),
  pedido_id: z.string().optional(),
});
export type DecisionResult = z.infer<typeof decisionResultSchema>;

export const proposalResultSchema = z.object({
  pedido_id: z.string(),
  mudancas: z.array(z.string()),
});
export type ProposalResult = z.infer<typeof proposalResultSchema>;

const seriesPoint = z.object({
  mes: z.string(),
  data_base: z.string(),
  ccis: z.number(),
  saldo_devedor: z.number(),
  acima_de_30_dias_pct: z.number(),
  acima_de_60_dias_pct: z.number(),
  acima_de_90_dias_pct: z.number(),
  valor_inadimplente: z.number(),
  valor_inadimplente_pct: z.number(),
});
export const seriesSchema = z.object({
  carteira: z.array(seriesPoint),
  veiculos: z.array(z.object({ nome: z.string().nullable(), pontos: z.array(seriesPoint) })),
});
export type CreditSeries = z.infer<typeof seriesSchema>;
export type SeriesPoint = z.infer<typeof seriesPoint>;

const scenario = z.object({
  faixa: z.string(),
  rotulo: z.string(),
  percentual: z.number(),
  provisao: z.number(),
});
export const simulationSchema = z.object({
  metodologia: z.string(),
  saldo_devedor: z.number(),
  provisao_atual: z.number(),
  provisao_simulada: z.number(),
  diferenca: z.number(),
  grupos_simulados: z.number(),
  grupos: z.array(
    z.object({
      chave: z.string(),
      devedor: z.string(),
      veiculo: z.string().nullable(),
      ccis: z.number(),
      saldo_devedor: z.number(),
      dias_de_atraso: z.number(),
      atual: scenario.nullable(),
      simulado: scenario.nullable(),
      diferenca: z.number(),
      faixas: z.array(z.object({ id: z.string(), rotulo: z.string(), percentual: z.number() })),
    })
  ),
});
export type Simulation = z.infer<typeof simulationSchema>;
export type SimulationGroup = Simulation['grupos'][number];
