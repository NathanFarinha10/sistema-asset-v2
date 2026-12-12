import { z } from 'zod';

export const SITUATIONS = ['na_carteira', 'fora_da_carteira', 'nunca_em_carteira'] as const;
export type PropertySituation = (typeof SITUATIONS)[number];

export const COMMERCIAL_STATES = [
  'vendido',
  'alugado',
  'bloqueado',
  'em_negociacao',
  'disponivel',
  'sem_carteira',
] as const;
export type CommercialState = (typeof COMMERCIAL_STATES)[number];

/** De onde vem o estado vendido: o fato registrado ou a saída da última carteira. */
export const SOLD_BY = ['venda_registrada', 'saida_da_carteira'] as const;

/** Os status que se definem à mão (Bloqueado tem o seu fluxo: Bloquear e Desbloquear). */
export const MANUAL_STATES = ['disponivel', 'em_negociacao', 'alugado', 'vendido'] as const;
export type ManualState = (typeof MANUAL_STATES)[number];

const manualStatusSchema = z
  .object({
    fato_id: z.string(),
    justificativa: z.string(),
    data: z.string().nullable(),
  })
  .nullable();

export const PERIODICITIES = ['mensal', 'bimestral', 'trimestral', 'semestral', 'anual'] as const;
export type Periodicity = (typeof PERIODICITIES)[number];

export const DEBT_SITUATIONS = [
  'em_aberto',
  'parcelado',
  'em_negociacao',
  'judicial',
  'quitado',
] as const;
export type DebtSituation = (typeof DEBT_SITUATIONS)[number];

export const NOTE_KINDS = [
  'juridico',
  'obra',
  'comercial',
  'financeiro',
  'documental',
  'vistoria',
  'outro',
] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];

export const LAWSUIT_KINDS = [
  'execucao',
  'cobranca',
  'despejo',
  'reintegracao_de_posse',
  'adjudicacao',
  'embargos',
  'recurso',
  'processo',
  'outro',
] as const;
export type LawsuitKind = (typeof LAWSUIT_KINDS)[number];

/** O lado do fundo na demanda. */
export const LAWSUIT_ROLES = ['autor', 'reu', 'terceiro'] as const;
export type LawsuitRole = (typeof LAWSUIT_ROLES)[number];

export const LAWSUIT_STATUSES = [
  'em_andamento',
  'suspensa',
  'sentenciada',
  'em_recurso',
  'arquivada',
  'encerrada',
] as const;
export type LawsuitStatus = (typeof LAWSUIT_STATUSES)[number];

const leaseSchema = z
  .object({
    fato_id: z.string(),
    inquilino: z.string().nullable(),
    aluguel: z.number().nullable(),
    inicio: z.string().nullable(),
    fim_previsto: z.string().nullable(),
    nota: z.string().nullable(),
  })
  .nullable();
export const PROPOSAL_STATUSES = [
  'recebida',
  'em_analise',
  'aprovada',
  'contrato_assinado',
  'vendida',
  'recusada',
] as const;
export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];

const saleSchema = z
  .object({
    fato_id: z.string(),
    data: z.string().nullable(),
    preco: z.number().nullable(),
    comprador: z.string().nullable(),
  })
  .nullable();

/** `/investment/real-estate`: os imóveis pela carteira, com o estado comercial dos fatos. */
export const overviewResponseSchema = z.object({
  data: z.string(),
  versao: z.string(),
  resumo: z.object({
    imoveis: z.number(),
    na_carteira: z.number(),
    fora_da_carteira: z.number(),
    nunca_em_carteira: z.number(),
    sem_matricula: z.number(),
    valor: z.number(),
    por_estado: z.record(z.string(), z.number()),
    propostas_abertas: z.number(),
    carrego_mensal: z.number(),
    debitos_em_aberto: z.number(),
    lucro_projetado: z.number(),
    imoveis_sem_preco: z.number(),
  }),
  empreendimentos: z.array(
    z.object({
      empreendimento: z.string(),
      imoveis: z.number(),
      na_carteira: z.number(),
      valor: z.number(),
    })
  ),
  imoveis: z.array(
    z.object({
      id: z.string(),
      nome: z.string(),
      empreendimento: z.string().nullable(),
      torre: z.string().nullable(),
      unidade: z.string().nullable(),
      matricula: z.string().nullable(),
      cartorio: z.string().nullable(),
      situacao: z.enum(SITUATIONS),
      estado: z.enum(COMMERCIAL_STATES),
      vendido_por: z.enum(SOLD_BY).nullable(),
      estado_manual: manualStatusSchema,
      propostas_abertas: z.number(),
      venda: saleSchema,
      locacao: leaseSchema,
      dias_em_estoque: z.number().nullable(),
      lucro_projetado: z.number().nullable(),
      carrego_mensal: z.number(),
      debitos_em_aberto: z.number(),
      motivo_do_bloqueio: z.string().nullable(),
      fundo_id: z.string().nullable(),
      fundo_nome: z.string().nullable(),
      primeira_carteira: z.string().nullable(),
      valor_inicial: z.number().nullable(),
      ultima_carteira: z.string().nullable(),
      valor_atual: z.number().nullable(),
      variacao: z.number().nullable(),
      variacao_pct: z.number().nullable(),
    })
  ),
});
export type RealEstate = z.infer<typeof overviewResponseSchema>;
export type RealEstateProperty = RealEstate['imoveis'][number];

const proposalSchema = z.object({
  id: z.string(),
  imovel_id: z.string(),
  cliente: z.string(),
  corretor: z.string().nullable(),
  valor: z.number(),
  forma_pagamento: z.string().nullable(),
  entrada: z.number().nullable(),
  parcelas: z.number().nullable(),
  validade: z.string().nullable(),
  nota: z.string().nullable(),
  etapa: z.enum(PROPOSAL_STATUSES),
  criada_em: z.string(),
  vencida: z.boolean(),
  motivo_da_recusa: z.string().nullable(),
  historico: z.array(
    z.object({ etapa: z.enum(PROPOSAL_STATUSES), em: z.string(), nota: z.string().nullable() })
  ),
});
export type Proposal = z.infer<typeof proposalSchema>;

/** `/investment/real-estate/properties/:id`: o imóvel, as propostas e a linha do tempo. */
export const propertyResponseSchema = z.object({
  imovel: z.object({
    id: z.string(),
    nome: z.string(),
    empreendimento: z.string().nullable(),
    torre: z.string().nullable(),
    unidade: z.string().nullable(),
    matricula: z.string().nullable(),
    cartorio: z.string().nullable(),
    situacao: z.enum(SITUATIONS),
    estado: z.enum(COMMERCIAL_STATES),
    vendido_por: z.enum(SOLD_BY).nullable(),
    estado_manual: manualStatusSchema,
    propostas_abertas: z.number(),
    motivo_do_bloqueio: z.string().nullable(),
    venda: saleSchema,
    locacao: leaseSchema,
    fundo_nome: z.string().nullable(),
    primeira_carteira: z.string().nullable(),
    valor_inicial: z.number().nullable(),
    ultima_carteira: z.string().nullable(),
    valor_atual: z.number().nullable(),
    variacao_pct: z.number().nullable(),
  }),
  propostas: z.array(proposalSchema),
  linha_do_tempo: z.array(
    z.object({
      id: z.string(),
      tipo: z.string(),
      rotulo: z.string(),
      data: z.string().nullable(),
      registrado_em: z.string(),
      proposta_id: z.string().nullable(),
      detalhes: z.record(z.string(), z.unknown()),
      estornado: z.boolean(),
      motivo_do_estorno: z.string().nullable(),
      registrado_por: z.string().nullable(),
      aprovado_por: z.string().nullable(),
    })
  ),
});
export type PropertyDetail = z.infer<typeof propertyResponseSchema>;

export const proposalsResponseSchema = z.object({
  propostas: z.array(proposalSchema.extend({ imovel_nome: z.string() })),
});
export type ProposalRow = z.infer<typeof proposalsResponseSchema>['propostas'][number];

/** O formulário da proposta (os campos chegam como texto e viram número no serviço). */
export const proposalFormSchema = z.object({
  cliente: z.string().trim().min(1, 'Informe o cliente.'),
  corretor: z.string().trim(),
  valor: z.string().trim().min(1, 'Informe o valor.'),
  forma_pagamento: z.string().trim(),
  entrada: z.string().trim(),
  parcelas: z.string().trim(),
  validade: z.string(),
  nota: z.string().trim(),
});
export type ProposalForm = z.infer<typeof proposalFormSchema>;

export const LEDGER_KINDS = ['despesa', 'custo', 'receita'] as const;
export type LedgerKind = (typeof LEDGER_KINDS)[number];

/** `/investment/real-estate/properties/:id/ledger`: o realizado do imóvel e o fluxo de caixa. */
export const ledgerResponseSchema = z.object({
  imovel: z.object({ id: z.string(), nome: z.string() }),
  versao: z.string(),
  lancamentos: z.array(
    z.object({
      id: z.string(),
      data: z.string(),
      tipo: z.enum(LEDGER_KINDS),
      categoria: z.string().nullable(),
      descricao: z.string(),
      valor: z.number(),
      nota: z.string().nullable(),
      registrado_em: z.string(),
      registrado_por: z.string().nullable(),
      estornado: z.boolean(),
      motivo_do_estorno: z.string().nullable(),
    })
  ),
  fluxo: z.object({
    meses: z.array(
      z.object({
        mes: z.string(),
        receitas: z.number(),
        despesas: z.number(),
        custos: z.number(),
        saldo: z.number(),
        acumulado: z.number(),
      })
    ),
    total_receitas: z.number(),
    total_despesas: z.number(),
    total_custos: z.number(),
    saldo: z.number(),
    saida_media_mensal: z.number(),
    por_categoria: z.array(
      z.object({ categoria: z.string(), tipo: z.enum(LEDGER_KINDS), total: z.number() })
    ),
    primeiro_mes: z.string().nullable(),
    ultimo_mes: z.string().nullable(),
  }),
});
export type Ledger = z.infer<typeof ledgerResponseSchema>;
export type LedgerEntry = Ledger['lancamentos'][number];

/** `/investment/real-estate/properties/:id/finance`: premissas, listas e métricas do imóvel. */
export const financeResponseSchema = z.object({
  imovel: z.object({ id: z.string(), nome: z.string() }),
  versao: z.string(),
  premissas: z.object({
    data_aquisicao: z.string().nullable(),
    valor_aquisicao: z.number().nullable(),
    valor_contabil: z.number().nullable(),
    valor_mercado: z.number().nullable(),
    preco_pedido: z.number().nullable(),
    comissao_pct: z.number().nullable(),
    valor_liquido_fundo: z.number().nullable(),
    data_estoque: z.string().nullable(),
    data_desligamento: z.string().nullable(),
    retomado: z.boolean(),
  }),
  despesas_recorrentes: z.array(
    z.object({
      id: z.string(),
      descricao: z.string(),
      valor: z.number(),
      periodicidade: z.enum(PERIODICITIES),
      pago_pelo_fundo: z.boolean(),
      valor_mensal: z.number(),
    })
  ),
  debitos: z.array(
    z.object({
      id: z.string(),
      descricao: z.string(),
      valor: z.number(),
      situacao: z.enum(DEBT_SITUATIONS),
      vencimento: z.string().nullable(),
      desde: z.string().nullable(),
    })
  ),
  parcelas: z.array(
    z.object({
      id: z.string(),
      descricao: z.string(),
      valor: z.number(),
      quantidade: z.number(),
      periodicidade: z.enum(PERIODICITIES),
      primeiro_vencimento: z.string(),
      ultimo_vencimento: z.string(),
      total: z.number(),
    })
  ),
  demandas: z.array(
    z.object({
      id: z.string(),
      tipo: z.enum(LAWSUIT_KINDS),
      descricao: z.string(),
      papel: z.enum(LAWSUIT_ROLES),
      situacao: z.enum(LAWSUIT_STATUSES),
      numero: z.string().nullable(),
      vara: z.string().nullable(),
      valor_da_causa: z.number().nullable(),
      distribuicao: z.string().nullable(),
      desde: z.string().nullable(),
    })
  ),
  metricas: z.object({
    valor_liquido_fundo: z.number().nullable(),
    custo_total: z.number().nullable(),
    roi: z.number().nullable(),
    excedente: z.number().nullable(),
    lucro_projetado: z.number().nullable(),
    dias_em_estoque: z.number().nullable(),
    carrego_mensal: z.number(),
    debitos_em_aberto: z.number(),
    total_do_fluxo: z.number(),
  }),
});
export type Finance = z.infer<typeof financeResponseSchema>;
