import { z } from 'zod';

/**
 * O contrato do Real Estate Equity (`/investment/real-estate-equity`). A tela lê o que a API
 * calculou (ADR 0008): nunca soma posição nem refaz conta. Os números de capital são MODELADOS pela
 * planilha (não caixa), e o NAV é a 100% do projeto (não a fatia do fundo).
 */

const num = z.number();
const maybe = z.number().nullable();
const month = z.string().nullable();

export const summarySchema = z.object({
  meses: num,
  inicio: month,
  fim: month,
  resultado_antes: num,
  resultado_apos: num,
  custo_do_financiamento: num,
  capital_exigido_antes: num,
  capital_exigido_apos: num,
  mes_do_pico_antes: month,
  mes_do_pico_apos: month,
  payback_antes: month,
  payback_apos: month,
  tir_antes: maybe,
  tir_apos: maybe,
  capital_poupado: num,
});
export type Summary = z.infer<typeof summarySchema>;

/** O cenário de financiamento: sem (capital próprio) ou com (financiamento à produção). */
export type Scenario = 'antes' | 'apos';

const trackRecordSchema = z.object({
  id: z.string(),
  nome: z.string(),
  fase: z.string().nullable(),
  entregue: z.boolean(),
  vgv: maybe,
  unidades: maybe,
  ticket_medio: maybe,
  capital_exigido: maybe,
  resultado: maybe,
  tir: maybe,
  payback: month,
  payback_meses: maybe,
  fonte: z.enum(['spreadsheet', 'none']),
});
export type TrackRecordRow = z.infer<typeof trackRecordSchema>;

export const dashboardSchema = z.object({
  data: z.string(),
  projetos: num,
  entregues: num,
  vgv_total: num,
  unidades_total: num,
  projetos_com_unidades: num,
  metricas: z.object({
    aportado: num,
    distribuido: num,
    nav: num,
    dpi: maybe,
    rvpi: maybe,
    moic: maybe,
    tir_agregada: maybe,
  }),
  curva_j: z.array(
    z.object({
      data: z.string(),
      aportado_acumulado: num,
      distribuido_acumulado: num,
      liquido_acumulado: num,
    })
  ),
  safras: z.array(
    z.object({
      safra: num,
      projetos: num,
      aportado: num,
      distribuido: num,
      nav: num,
      tvpi: maybe,
      dpi: maybe,
      tir: maybe,
    })
  ),
  consolidado: summarySchema,
  curva_de_exposicao: z.array(z.object({ mes: z.string(), acumulado: num })),
  track_record: z.array(trackRecordSchema),
  sem_fluxo: z.array(z.string()),
  origem: z.object({ capital: z.string(), nav: z.string() }),
  participacao_na_carteira: z.array(
    z.object({
      instrumento_id: z.string(),
      nome: z.string(),
      valor: num,
      de: z.string().nullable(),
      ate: z.string().nullable(),
      fundos: z.array(
        z.object({ fundo_id: z.string(), fundo: z.string(), data: z.string(), valor: num })
      ),
    })
  ),
});
export type EquityDashboard = z.infer<typeof dashboardSchema>;

const constructionSchema = z.object({
  base: z.enum(['construction', 'construction_cost']),
  total: num,
  pos_obra_total: num,
  taxa_de_obra_total: num,
  inicio: month,
  fim: month,
  duracao_meses: num,
  pico: z.object({ mes: z.string(), valor: num }).nullable(),
  hoje: z
    .object({ mes: z.string(), pct: num, fase: z.enum(['pre', 'construction', 'post']) })
    .nullable(),
  pos_obra_ate: month,
  marcos: z.array(z.object({ mes: z.string(), rotulo: z.string(), tipo: z.string() })),
  pontos: z.array(z.object({ mes: z.string(), obra_do_mes: num, obra_acumulada: num, pct: num })),
});

const timelineSchema = z.object({
  empreendimento_id: z.string(),
  nome: z.string(),
  fatia: num,
  fase: z.string(),
  inicio: month,
  fim: month,
  obra_inicio: month,
  obra_fim: month,
  obra_total: num,
  obra_pct_hoje: maybe,
  lancamento: month,
  entrega: month,
  fim_de_obra: month,
  financiamento_inicio: month,
  financiamento_fim: month,
  financiamento_meses: num,
  financiado: num,
  amortizado: num,
  desligamento: month,
  /** A última liberação e a primeira amortização do crédito. */
  liberacao_fim: month,
  amortizacao_inicio: month,
  /** O previsto (curva de custo da planilha) e o realizado (medição física), em % acumulado. */
  obra_prevista: z.array(z.object({ mes: z.string(), pct: num })),
  obra_medida: z.array(z.object({ mes: z.string(), pct: num })),
  obra_pct_medida: maybe,
  /** Realizado − previsto no mês da última medição, em pontos percentuais. */
  desvio_da_obra: maybe,
});
export type Timeline = z.infer<typeof timelineSchema>;

export const projectSchema = z.object({
  empreendimento: z.object({
    id: z.string(),
    nome: z.string(),
    data: z.string(),
    dados: z
      .object({
        fase: z.string().nullable(),
        vgv: maybe,
        custo_total: maybe,
        unidades: maybe,
        ticket_medio: maybe,
        inicio: z.string().nullable(),
        cidade: z.string().nullable(),
        uf: z.string().nullable(),
        vigente_desde: z.string().nullable().optional(),
      })
      .nullable(),
  }),
  metricas: z.object({
    aportado: num,
    distribuido: num,
    aportado_liquido: num,
    resultado_projetado: maybe,
    tir_projetada: maybe,
    tir_realizada: maybe,
    capital_exigido: maybe,
    capital_ainda_exigido: maybe,
    payback: month,
    payback_meses: maybe,
    nav: maybe,
    fonte: z.enum(['spreadsheet', 'none']),
  }),
  projecao: z
    .object({
      resumo: summarySchema,
      pontos: z.array(
        z.object({
          mes: z.string(),
          antes: num,
          apos: num,
          acumulado_antes: num,
          acumulado_apos: num,
        })
      ),
    })
    .nullable(),
  obra: constructionSchema,
  linha_do_tempo: timelineSchema,
  grade: z.array(
    z.object({
      mes: z.string(),
      vendas_liquidas: num,
      vgv_liquido: num,
      receita: num,
      gastos: num,
      antes_do_financiamento: num,
      acumulado_antes: num,
      saldo_mensal: num,
      acumulado_apos: num,
      evolucao_da_obra: num,
    })
  ),
  capital: z.object({
    origem: z.string(),
    movimentos: z.array(
      z.object({ data: z.string(), aporte: num, distribuicao: num, acumulado: num })
    ),
    controle: z
      .object({
        aplicavel: z.boolean(),
        chamado: num,
        devolvido: num,
        liquido: num,
        pico: num,
        mes_do_pico: month,
        primeira_chamada: month,
        primeira_devolucao: month,
        payback: month,
        tir: maybe,
      })
      .nullable(),
  }),
  marcacoes: z.array(
    z.object({
      data: z.string(),
      metodo: z.string(),
      valor: num,
      base: z.string(),
      nota: z.string().nullable(),
    })
  ),
  ponte_do_nav: z.object({
    aportado_liquido: num,
    valorizacao: num,
    nav: maybe,
    avaliado: z.boolean(),
    ultima_marcacao: month,
    periodos: z.array(
      z.object({
        data: z.string(),
        metodo: z.string(),
        nav: num,
        aportes: num,
        distribuicoes: num,
        valorizacao: num,
      })
    ),
  }),
  dcf: z
    .object({
      taxa: num,
      valor_presente: num,
      nominal: num,
      primeiro_mes: month,
      ultimo_mes: month,
      meses: num,
      sensibilidade: z.array(z.object({ taxa: num, valor_presente: num })),
    })
    .nullable(),
  medicoes: z.array(
    z.object({
      data: z.string(),
      obra_pct: maybe,
      vendas_pct: maybe,
      receita_acumulada: maybe,
      custo_acumulado: maybe,
    })
  ),
  socios: z.array(
    z.object({ instrumento_id: z.string().nullable(), nome: z.string(), percentual: maybe })
  ),
  /** O fluxo mensal por rubrica, já com os ajustes do analista por cima da planilha. */
  fluxo: z.array(
    z.object({
      mes: z.string(),
      evento: z.string().nullable(),
      valores: z.record(z.string(), maybe),
    })
  ),
  /** Cada ajuste do analista: o valor, o motivo e o que a planilha traz hoje na célula. */
  ajustes: z.array(
    z.object({
      mes: z.string(),
      rubrica: z.string(),
      valor: num,
      base_agora: maybe,
      base_quando_ajustou: maybe,
      planilha_mudou: z.boolean(),
      motivo: z.string(),
      ajustado_por: z.string().nullable(),
      ajustado_em: z.string(),
    })
  ),
});
export type FlowAdjustmentItem = z.infer<typeof projectSchema>['ajustes'][number];
export type EquityProject = z.infer<typeof projectSchema>;

/* ------------------------------------------------ books ------------------------------------------------ */

const scenarioSchema = z.object({
  capital_exigido: num,
  resultado: num,
  tir: maybe,
  payback: month,
});

export const bookResultSchema = z.object({
  vgv_alocado: num,
  unidades_alocadas: num,
  resumo: summarySchema,
  fluxo_mensal: z.array(
    z.object({
      mes: z.string(),
      antes: num,
      apos: num,
      acumulado_antes: num,
      acumulado_apos: num,
    })
  ),
  itens: z.array(
    z.object({
      empreendimento_id: z.string(),
      nome: z.string(),
      fase: z.string().nullable(),
      cidade: z.string().nullable(),
      uf: z.string().nullable(),
      fatia: num,
      vgv_alocado: num,
      unidades_alocadas: maybe,
      ticket_medio: maybe,
      inicio: month,
      fim: month,
      /** O fluxo do mês do projeto na fatia alocada; a soma dos itens é o fluxo do book. */
      fluxo_mensal: z.array(z.object({ mes: z.string(), antes: num, apos: num })),
      cenarios: z.object({ antes: scenarioSchema, apos: scenarioSchema }).nullable(),
    })
  ),
  obra: z.object({
    total: num,
    inicio: month,
    fim: month,
    pico: z.object({ mes: z.string(), valor: num }).nullable(),
    executado_pct: maybe,
    projetos_pelo_custo_cheio: z.array(z.string()),
    pontos: z.array(z.object({ mes: z.string(), obra_do_mes: num, obra_acumulada: num, pct: num })),
  }),
  linha_do_tempo: z.array(timelineSchema),
  sem_fluxo: z.array(z.string()),
});
export type BookResult = z.infer<typeof bookResultSchema>;

export const booksSchema = z.object({
  books: z.array(
    z.object({
      id: z.string(),
      nome: z.string(),
      observacoes: z.string().nullable(),
      empreendimentos: num,
      vigente_desde: z.string().nullable(),
    })
  ),
});
export type BookListItem = z.infer<typeof booksSchema>['books'][number];

export const bookSchema = z.object({
  book: z.object({
    id: z.string(),
    nome: z.string(),
    observacoes: z.string().nullable(),
    vigente_desde: z.string().nullable(),
    natureza: z.string(),
    alocacoes: z.array(z.object({ empreendimento_id: z.string(), nome: z.string(), fatia: num })),
    resultado: bookResultSchema.nullable(),
    historico: z.array(
      z.object({
        id: z.string(),
        nome: z.string(),
        empreendimentos: num,
        vigente_desde: z.string().nullable(),
        vigente_ate: z.string().nullable(),
        conhecido_desde: z.string(),
        registrado_por: z.string().nullable(),
      })
    ),
  }),
});
export type EquityBook = z.infer<typeof bookSchema>['book'];

export const projectOptionsSchema = z.object({
  empreendimentos: z.array(z.object({ id: z.string(), nome: z.string() })),
});
export type ProjectOption = z.infer<typeof projectOptionsSchema>['empreendimentos'][number];

/* ---------------------------------------------- organograma ---------------------------------------------- */

export interface OrganogramNode {
  instrumento_id: string;
  nome: string;
  percentual: number | null;
  percentual_efetivo: number | null;
  empreendimento_id: string | null;
  outros_socios: { instrumento_id: string | null; nome: string; percentual: number | null }[];
  falta_para_100: number | null;
  detem: OrganogramNode[];
}

const organogramNodeSchema: z.ZodType<OrganogramNode> = z.lazy(() =>
  z.object({
    instrumento_id: z.string(),
    nome: z.string(),
    percentual: maybe,
    percentual_efetivo: maybe,
    empreendimento_id: z.string().nullable(),
    outros_socios: z.array(
      z.object({ instrumento_id: z.string().nullable(), nome: z.string(), percentual: maybe })
    ),
    falta_para_100: maybe,
    detem: z.array(organogramNodeSchema),
  })
);

export const organogramSchema = z.object({
  raizes: z.array(organogramNodeSchema),
  degraus_sem_percentual: num,
});
export type Organogram = z.infer<typeof organogramSchema>;

/** O corpo de criar e editar book. */
export interface BookPayload {
  nome?: string;
  observacoes?: string | null;
  alocacoes?: { empreendimento_id: string; fatia: number }[];
  vigente_desde?: string | null;
}
