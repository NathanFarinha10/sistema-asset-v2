import { z } from 'zod';

export const SITUATIONS = ['na_carteira', 'fora_da_carteira', 'nunca_em_carteira'] as const;
export type PropertySituation = (typeof SITUATIONS)[number];

export const COMMERCIAL_STATES = [
  'vendido',
  'bloqueado',
  'em_negociacao',
  'disponivel',
  'fora_da_carteira',
  'sem_carteira',
] as const;
export type CommercialState = (typeof COMMERCIAL_STATES)[number];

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
      propostas_abertas: z.number(),
      venda: saleSchema,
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
    propostas_abertas: z.number(),
    motivo_do_bloqueio: z.string().nullable(),
    venda: saleSchema,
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
