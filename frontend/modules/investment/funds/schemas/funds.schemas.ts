import { z } from 'zod';

import { accountSchema, effectiveSheetSchema, fundSheetSchema } from '@/shared/config/fundSheet';

/** Respostas de `/investment/fund-overview`, `/investment/ingestion/positions/:id` e do cadastro. */

const positionSchema = z.object({
  carteira_id: z.string(),
  data: z.string(),
  fonte: z.string(),
  reconstrucao: z.boolean(),
  pl: z.number(),
  cota: z.number(),
  cotas: z.number(),
  concilia: z.boolean(),
});
export type PositionSummary = z.infer<typeof positionSchema>;

const classSchema = z.object({
  id: z.string(),
  nome: z.string(),
  tipo: z.string(),
  encerrada: z.boolean(),
  ultima_carteira: positionSchema.nullable(),
  dias_desde: z.number().nullable(),
  ultima_oficial: positionSchema.nullable(),
});

const fundSchema = z.object({
  id: z.string(),
  cnpj: z.string(),
  nome: z.string(),
  gestora: z.string().nullable(),
  administrador: z.string().nullable(),
  pl: z.number().nullable(),
  data_pl: z.string().nullable(),
  pl_ausente: z.enum(['sem_carteira', 'classe_sem_carteira', 'datas_diferentes']).nullable(),
  classes: z.array(classSchema),
});
export type FundOverview = z.infer<typeof fundSchema>;
export type FundClassOverview = FundOverview['classes'][number];

export const fundListResponseSchema = z.object({ data: z.string(), fundos: z.array(fundSchema) });

/** A estrutura do fundo com mais de uma subclasse viva (subordinação e índices, do backend). */
const structureSchema = z.object({
  classes: z.array(
    z.object({
      id: z.string(),
      nome: z.string(),
      tipo: z.string(),
      senioridade: z.number(),
      pl: z.number(),
      participacao: z.number(),
      cota: z.number(),
      data: z.string(),
    })
  ),
  pl_total: z.number(),
  subordinacao: z.number(),
  subordinacao_subordinada: z.number(),
  mesma_data: z.boolean(),
});
export type FundStructure = z.infer<typeof structureSchema>;

export const fundDetailResponseSchema = z.object({
  data: z.string(),
  fundo: fundSchema.extend({
    /** A subclasse que a página abre: a que carrega a carteira. */
    classe_da_carteira: z.string().nullable(),
    classes: z.array(
      classSchema.extend({ linhas_da_ultima: z.number(), historico: z.array(positionSchema) })
    ),
    estrutura: structureSchema.nullable(),
  }),
});
export type FundDetail = z.infer<typeof fundDetailResponseSchema>['fundo'];

/** O mínimo do cadastro que a aba Cadastro mostra (a edição fica em Cadastro › Fundos). */
export const registryResponseSchema = z.object({
  fundo: z.object({
    id: z.string(),
    cnpj: z.string(),
    nome: z.string(),
    tipo_anbima: z.string().nullable(),
    gestora: z.object({ cnpj: z.string().nullable(), nome: z.string().nullable() }).nullable(),
    administrador: z
      .object({ cnpj: z.string().nullable(), nome: z.string().nullable() })
      .nullable(),
    custodiante: z.object({ cnpj: z.string().nullable(), nome: z.string().nullable() }).nullable(),
    auditor: z.object({ cnpj: z.string().nullable(), nome: z.string().nullable() }).nullable(),
    escriturador: z.object({ cnpj: z.string().nullable(), nome: z.string().nullable() }).nullable(),
    distribuidor: z.object({ cnpj: z.string().nullable(), nome: z.string().nullable() }).nullable(),
    prazos: z.object({
      aplicacao_cotizacao: z.number().nullable(),
      aplicacao_liquidacao: z.number().nullable(),
      resgate_cotizacao: z.number().nullable(),
      resgate_liquidacao: z.number().nullable(),
      contagem: z.string().nullable(),
    }),
    listado: z.boolean().nullable(),
    ticker: z.string().nullable(),
    condominio: z.string().nullable(),
    taxas: z.object({
      gestao: z.number().nullable(),
      administracao: z.number().nullable(),
      custodia: z.number().nullable(),
    }),
    ficha: fundSheetSchema,
    contas: z.array(accountSchema),
    classes: z.array(
      z.object({
        id: z.string(),
        nome: z.string(),
        tipo: z.string(),
        encerrada: z.boolean(),
        vigente_desde: z.string().nullable(),
        vigente_ate: z.string().nullable(),
        ficha_efetiva: effectiveSheetSchema,
        identificadores: z.array(z.object({ tipo: z.string(), valor: z.string() })),
      })
    ),
  }),
});
export type FundRegistry = z.infer<typeof registryResponseSchema>['fundo'];

/** `/investment/funds/:id/evolution`: a série de PL e cota patrimonial de cada subclasse. */
export const evolutionResponseSchema = z.object({
  data: z.string(),
  fundo_id: z.string(),
  classes: z.array(
    z.object({
      id: z.string(),
      nome: z.string(),
      encerrada: z.boolean(),
      retorno_acumulado: z.number().nullable(),
      pontos: z.array(
        z.object({ data: z.string(), pl: z.number(), cota: z.number(), fonte: z.string() })
      ),
      pagamentos: z.object({
        quantidade: z.number(),
        total: z.number(),
        sem_valor: z.number(),
      }),
    })
  ),
});
export type FundEvolution = z.infer<typeof evolutionResponseSchema>;
export type ClassEvolution = FundEvolution['classes'][number];

const bucketSchema = z.object({
  chave: z.string(),
  rotulo: z.string(),
  valor: z.number(),
  pct_pl: z.number(),
  quantidade: z.number(),
});

/** `/investment/funds/:id/analysis`: Composição e Vencimentos da subclasse (números prontos). */
export const analysisResponseSchema = z.object({
  data: z.string(),
  classe: z.object({ id: z.string(), nome: z.string() }),
  carteira: positionSchema.nullable(),
  analise: z
    .object({
      versao: z.string(),
      linhas: z.number(),
      composicao: z.object({
        perfil: z.string(),
        credito: z.object({
          exposicao: z.number(),
          pct_pl: z.number(),
          pdd_estimada: z.number(),
          pdd_pct_credito: z.number(),
          provisionado: z.number(),
          provisionado_pct_credito: z.number(),
          maiores_pdd: z.array(
            z.object({
              descricao: z.string(),
              emissor: z.string().nullable(),
              valor: z.number(),
              pct_provisao: z.number(),
              provisao: z.number(),
              indexador: z.string().nullable(),
              vencimento: z.string().nullable(),
            })
          ),
        }),
        emissores: z.object({
          quantidade: z.number(),
          maior_pct_pl: z.number(),
          cinco_maiores_pct_pl: z.number(),
          maiores: z.array(
            z.object({ cnpj: z.string(), nome: z.string(), valor: z.number(), pct_pl: z.number() })
          ),
        }),
        por_segmento: z.array(bucketSchema),
        por_indexador: z.array(bucketSchema),
        derivativos: z.object({
          tem: z.boolean(),
          exposicao_bruta: z.number(),
          exposicao_bruta_pct_pl: z.number(),
          exposicao_liquida: z.number(),
          vendido: z.number(),
          vendido_pct_pl: z.number(),
          vendidas: z.number(),
          opcoes: z.array(
            z.object({
              descricao: z.string(),
              codigo: z.string().nullable(),
              ativo_base: z.string().nullable(),
              operacao: z.string().nullable(),
              strike: z.number().nullable(),
              vencimento: z.string().nullable(),
              valor: z.number(),
              hedge: z.boolean(),
            })
          ),
          aluguel: z.array(
            z.object({
              descricao: z.string(),
              codigo: z.string().nullable(),
              nocional: z.number(),
              taxa: z.number().nullable(),
              vencimento: z.string().nullable(),
            })
          ),
          aluguel_total: z.number(),
          aluguel_pct_pl: z.number(),
        }),
        lacunas: z.object({
          credito_sem_pdd_no_arquivo: z.boolean(),
          credito_sem_emissor: z.number(),
        }),
      }),
      indicadores: z.object({
        perfil_da_carteira: z.object({ chave: z.string(), pct_pl: z.number() }),
        concentracao: z.object({
          top1_pct_pl: z.number(),
          top5_pct_pl: z.number(),
          top10_pct_pl: z.number(),
          hhi: z.number(),
          numero_efetivo: z.number(),
          maiores: z.array(
            z.object({
              descricao: z.string(),
              codigo: z.string().nullable(),
              tipo: z.string(),
              valor: z.number(),
              pct_pl: z.number(),
            })
          ),
        }),
        liquidez: z.object({
          caixa: z.number(),
          titulos_publicos: z.number(),
          listados: z.number(),
          imediata: z.number(),
          imediata_pct_pl: z.number(),
          a_pagar: z.number(),
          a_receber: z.number(),
          cobertura: z.number().nullable(),
        }),
        por_tipo: z.array(bucketSchema),
        fundos: z
          .object({
            quantidade: z.number(),
            valor: z.number(),
            pct_pl: z.number(),
            listados_valor: z.number(),
            listados_pct_fundos: z.number(),
            nao_listados_valor: z.number(),
            posicoes: z.array(
              z.object({
                descricao: z.string(),
                codigo: z.string().nullable(),
                tipo: z.string(),
                emissor: z.string().nullable(),
                valor: z.number(),
                pct_pl: z.number(),
                listado: z.boolean(),
                gestor: z.string().nullable(),
                segmento: z.string().nullable(),
              })
            ),
            por_gestor: z.array(bucketSchema),
            por_segmento: z.array(bucketSchema),
            sem_gestor: z.number(),
          })
          .nullable(),
        credito: z
          .object({
            devedores: z.object({
              quantidade: z.number(),
              maior_pct_pl: z.number(),
              cinco_maiores_pct_pl: z.number(),
              maiores: z.array(
                z.object({
                  chave: z.string(),
                  nome: z.string(),
                  cnpj: z.string().nullable(),
                  valor: z.number(),
                  pct_pl: z.number(),
                  ativos: z.number(),
                })
              ),
              sem_devedor: z.object({ quantidade: z.number(), valor: z.number() }),
            }),
            por_rating: z.array(bucketSchema),
          })
          .nullable(),
        imoveis: z
          .object({
            unidades: z.number(),
            valor: z.number(),
            pct_pl: z.number(),
            area_total: z.number(),
            por_empreendimento: z.array(
              z.object({
                chave: z.string(),
                rotulo: z.string(),
                valor: z.number(),
                pct_pl: z.number(),
                unidades: z.number(),
                area: z.number(),
                cidades: z.array(z.string()),
              })
            ),
            por_tipo: z.array(bucketSchema),
          })
          .nullable(),
      }),
      vencimentos: z.object({
        faixas: z.array(
          z.object({
            chave: z.string(),
            rotulo: z.string(),
            valor: z.number(),
            quantidade: z.number(),
            pct: z.number(),
          })
        ),
        sem_vencimento: z.number(),
        vencido: z.number(),
        prazo_medio_dias: z.number().nullable(),
        taxas: z.object({
          manchete: z.string().nullable(),
          base: z.number(),
          familias: z.array(
            z.object({
              familia: z.string(),
              rotulo: z.string(),
              taxa_media: z.number(),
              valor: z.number(),
              pct: z.number(),
              quantidade: z.number(),
            })
          ),
          fora_da_media: z.array(
            z.object({ descricao: z.string(), taxa: z.number(), valor: z.number() })
          ),
        }),
        proximos: z.array(
          z.object({
            descricao: z.string(),
            emissor: z.string().nullable(),
            vencimento: z.string(),
            valor: z.number(),
            indexador: z.string().nullable(),
            dias: z.number(),
            risco: z.string().nullable(),
          })
        ),
        fluxo: z.array(
          z.object({
            data: z.string(),
            sentido: z.string().nullable(),
            codigo: z.string().nullable(),
            valor: z.number(),
          })
        ),
        a_receber: z.number(),
        a_pagar: z.number(),
      }),
    })
    .nullable(),
});
export type FundAnalysis = z.infer<typeof analysisResponseSchema>;

/** Por que a posição tem ou não tem custo médio histórico. */
export const costStatusSchema = z.enum([
  'calculado',
  'sem_instrumento',
  'sem_historico',
  'quantidade_nao_explicada',
  'preco_ausente',
  'evento_sem_custo',
  'posicao_vendida',
  'nao_se_aplica',
]);
export type CostStatus = z.infer<typeof costStatusSchema>;

/** De onde saiu o custo de partida (o preço médio informado vale mais que o histórico). */
export const costBasisSchema = z.enum([
  'preco_medio_informado',
  'pu_de_compra',
  'primeira_carteira',
  'movimentacao',
]);
export type CostBasis = z.infer<typeof costBasisSchema>;

/** `/investment/funds/:id/positions/:carteiraId`: a carteira do dia (aba Carteira). */
export const dayPortfolioResponseSchema = z.object({
  carteira: z.object({
    id: z.string(),
    data: z.string(),
    fonte: z.string(),
    pl: z.number(),
    cota: z.number(),
    cotas: z.number(),
    total_ativos: z.number(),
    a_receber: z.number().nullable(),
    a_pagar: z.number().nullable(),
    concilia: z.boolean(),
  }),
  identidade: z.object({
    ativos: z.number(),
    a_receber: z.number(),
    a_pagar: z.number(),
    pl: z.number(),
    diferenca: z.number(),
    fecha: z.boolean(),
  }),
  anterior: z.object({ id: z.string(), data: z.string() }).nullable(),
  /** O PL contra a carteira anterior da mesma subclasse, em %; nulo sem carteira anterior. */
  variacao_pl_pct: z.number().nullable(),
  /** A soma do resultado acumulado das linhas com custo, e quantas entraram (motor `positionCost`). */
  resultado_acumulado: z.object({
    versao: z.string(),
    total: z.number(),
    ativos_com_custo: z.number(),
    ativos_aplicaveis: z.number(),
    completo: z.boolean(),
  }),
  linhas: z.array(
    z.object({
      ordem: z.number(),
      bloco: z.string(),
      /** A classe de ativo de topo do instrumento; nula na linha sem instrumento no cadastro. */
      classe_ativo: z.object({ id: z.string(), nome: z.string() }).nullable(),
      descricao: z.string(),
      codigo: z.string().nullable(),
      isin: z.string().nullable(),
      emissor_cnpj: z.string().nullable(),
      indexador: z.string().nullable(),
      taxa: z.number().nullable(),
      vencimento: z.string().nullable(),
      quantidade: z.number().nullable(),
      pu: z.number().nullable(),
      valor: z.number(),
      pct_pl: z.number().nullable(),
      pdd_pct: z.number().nullable(),
      /** O valor da PDD da linha em reais (valor × % de provisão); nulo sem PDD. */
      pdd_valor: z.number().nullable(),
      /** O custo médio histórico por unidade; nulo quando a posição não tem custo (ver a situação). */
      custo_medio: z.number().nullable(),
      custo_total: z.number().nullable(),
      /** Valor ÷ custo − 1, em %. */
      rentabilidade_acumulada_pct: z.number().nullable(),
      /** Valor − custo, em reais. */
      resultado_acumulado: z.number().nullable(),
      custo_situacao: costStatusSchema,
      custo_base: costBasisSchema.nullable(),
      custo_desde: z.string().nullable(),
      operacao: z.string().nullable(),
      instrumento_id: z.string().nullable(),
    })
  ),
  provisoes: z.array(
    z.object({
      codigo: z.string().nullable(),
      /** A identificação que o analista deu ao código dentro do fundo; nulo sem identificação. */
      apelido: z.string().nullable(),
      sentido: z.string().nullable(),
      data: z.string().nullable(),
      valor: z.number(),
    })
  ),
});
export type DayPortfolio = z.infer<typeof dayPortfolioResponseSchema>;

const provisionStatusSchema = z.enum(['entrou', 'saiu', 'alterado', 'igual']);
const provisionTotalsSchema = z.object({
  hoje: z.number(),
  anterior: z.number().nullable(),
  variacao: z.number().nullable(),
});

/**
 * /investment/funds/:id/positions/:carteiraId/provisions: as provisões contra as da carteira
 * anterior da mesma subclasse. Sem carteira anterior, nterior é nulo e a situação e a variação
 * vêm nulas.
 */
export const provisionsResponseSchema = z.object({
  carteira: z.object({ id: z.string(), data: z.string(), fonte: z.string() }),
  anterior: z.object({ id: z.string(), data: z.string() }).nullable(),
  versao: z.string(),
  totais: z.object({ a_pagar: provisionTotalsSchema, a_receber: provisionTotalsSchema }),
  quantidades: z.object({
    entrou: z.number(),
    saiu: z.number(),
    alterado: z.number(),
    igual: z.number(),
  }),
  por_codigo: z.array(
    z.object({
      chave: z.string(),
      codigo: z.string().nullable(),
      apelido: z.string().nullable(),
      sentido: z.string().nullable(),
      quantidade: z.number(),
      quantidade_anterior: z.number().nullable(),
      total: z.number(),
      total_anterior: z.number().nullable(),
      variacao: z.number().nullable(),
      variacao_pct: z.number().nullable(),
      situacao: provisionStatusSchema.nullable(),
    })
  ),
  linhas: z.array(
    z.object({
      chave: z.string(),
      codigo: z.string().nullable(),
      apelido: z.string().nullable(),
      sentido: z.string().nullable(),
      data: z.string().nullable(),
      /** Nulo no que saiu. */
      valor: z.number().nullable(),
      valor_anterior: z.number().nullable(),
      variacao: z.number().nullable(),
      variacao_pct: z.number().nullable(),
      situacao: provisionStatusSchema.nullable(),
    })
  ),
});
export type ProvisionsView = z.infer<typeof provisionsResponseSchema>;
export type ProvisionCodeRow = ProvisionsView['por_codigo'][number];
export type ProvisionLineRow = ProvisionsView['linhas'][number];
export type ProvisionStatus = z.infer<typeof provisionStatusSchema>;

/** PUT /investment/funds/:id/provision-aliases/:codigo: a identificação de agora (nulo = limpo). */
export const provisionAliasResponseSchema = z.object({
  codigo: z.string(),
  apelido: z.string().nullable(),
});

const comparisonSideSchema = z.object({
  lotes: z.number(),
  quantidade: z.number().nullable(),
  pu: z.number().nullable(),
  valor: z.number(),
});

/** `/investment/funds/:id/positions/:carteiraId/comparison`: a carteira contra a anterior. */
export const comparisonResponseSchema = z.object({
  carteira: z.object({ id: z.string(), data: z.string(), fonte: z.string() }),
  anterior: z.object({ id: z.string(), data: z.string() }).nullable(),
  comparacao: z
    .object({
      versao: z.string(),
      totais: z.object({ hoje: z.number(), anterior: z.number(), variacao: z.number() }),
      quantidades: z.object({
        entrou: z.number(),
        saiu: z.number(),
        alterado: z.number(),
        igual: z.number(),
      }),
      linhas: z.array(
        z.object({
          chave: z.string(),
          descricao: z.string(),
          instrumento_id: z.string().nullable(),
          categoria: z.enum(['entrou', 'saiu', 'alterado', 'igual']),
          mudancas: z.array(z.enum(['quantidade', 'preco', 'valor'])),
          hoje: comparisonSideSchema.nullable(),
          anterior: comparisonSideSchema.nullable(),
          variacao_valor: z.number(),
          /** A variação do valor sobre o valor da anterior, em %; nula para o que entrou. */
          variacao_valor_pct: z.number().nullable(),
          /** O PU de hoje contra o da anterior, em valor e em %; nulos sem PU dos dois lados. */
          variacao_pu: z.number().nullable(),
          variacao_pu_pct: z.number().nullable(),
          variacao_quantidade: z.number().nullable(),
          valor_da_variacao_quantidade: z.number().nullable(),
        })
      ),
    })
    .nullable(),
});
export type PortfolioComparison = z.infer<typeof comparisonResponseSchema>;
export type ComparisonRow = NonNullable<PortfolioComparison['comparacao']>['linhas'][number];

/** `/investment/funds/:id/subclasses/:classId/fees`: a simulação das taxas apropriadas no mês. */
export const classFeesResponseSchema = z.object({
  competencia: z.string(),
  base: z.number(),
  taxas_cadastradas: z.object({
    administracao: z.number().nullable(),
    gestao: z.number().nullable(),
    custodia: z.number().nullable(),
  }),
  apropriacao: z.object({
    versao: z.string(),
    administracao: z.number(),
    gestao: z.number(),
    total: z.number(),
    pl_medio: z.number(),
    dias_apropriados: z.number(),
    custo_efetivo_aa: z.number(),
    dias_sem_base: z.array(z.string()),
    dias: z.array(
      z.object({
        data: z.string(),
        pl_base: z.number(),
        data_pl_base: z.string(),
        dias: z.number(),
        administracao: z.number(),
        gestao: z.number(),
        total: z.number(),
        administracao_acumulada: z.number(),
        gestao_acumulada: z.number(),
        total_acumulado: z.number(),
      })
    ),
  }),
});
export type ClassFees = z.infer<typeof classFeesResponseSchema>;

/** Um preço médio informado pelo analista (lançar e anular; só se acrescenta). */
export const costAnchorRecordSchema = z.object({
  id: z.string(),
  classe_id: z.string(),
  instrumento_id: z.string(),
  descricao: z.string(),
  data_base: z.string(),
  quantidade: z.number(),
  preco_medio: z.number(),
  motivo: z.string(),
  registrado_em: z.string(),
  registrado_por: z.string().nullable(),
  situacao: z.enum(['vigente', 'anulado']),
  anulado_em: z.string().nullable(),
  anulado_por: z.string().nullable(),
  motivo_anulacao: z.string().nullable(),
});
export type CostAnchorRecord = z.infer<typeof costAnchorRecordSchema>;

/** `/investment/funds/:id/positions/:carteiraId/cost-anchors`: Carteira › Preço Médio. */
export const costAnchorsResponseSchema = z.object({
  carteira: z.object({ id: z.string(), data: z.string(), classe_id: z.string().nullable() }),
  versao: z.string(),
  ativos: z.array(
    z.object({
      instrumento_id: z.string(),
      descricao: z.string(),
      codigo: z.string().nullable(),
      quantidade: z.number(),
      valor: z.number(),
      custo_medio: z.number().nullable(),
      custo_situacao: costStatusSchema,
      custo_base: costBasisSchema.nullable(),
      custo_desde: z.string().nullable(),
    })
  ),
  lancamentos: z.array(costAnchorRecordSchema),
});
export type CostAnchorsView = z.infer<typeof costAnchorsResponseSchema>;
export type CostAnchorAsset = CostAnchorsView['ativos'][number];

/** O corpo de POST /investment/funds/:id/cost-anchors. */
export interface NewCostAnchor {
  classe_id: string;
  instrumento_id: string;
  descricao: string;
  data_base: string;
  quantidade: number;
  preco_medio: number;
  motivo: string;
}
