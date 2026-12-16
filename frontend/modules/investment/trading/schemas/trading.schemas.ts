import { z } from 'zod';

/** Respostas de `/investment/trading`, validadas na borda. */

/** A base congelada na solicitação: a carteira, o PL e o peso da operação no PL (só informação). */
const baseSchema = z.object({
  data_base: z.string().nullable(),
  pl: z.number().nullable(),
  pct_pl: z.number().nullable(),
});

const stageSchema = z.object({
  etapa: z.string(),
  nome: z.string(),
  exigida: z.boolean(),
  feita: z.boolean(),
  resultado: z.string().nullable(),
  resultado_nome: z.string().nullable(),
});

const taskSchema = z
  .object({
    id: z.string(),
    etapa: z.string(),
    area: z.string().nullable(),
    area_nome: z.string().nullable(),
    responsavel: z.object({ id: z.string(), nome: z.string() }).nullable(),
    prazo: z.string().nullable(),
    atrasada: z.boolean(),
  })
  .nullable();

const summaryShape = {
  id: z.string(),
  fundo_id: z.string(),
  fundo_nome: z.string(),
  classe_id: z.string(),
  classe_nome: z.string().nullable(),
  lado: z.enum(['compra', 'venda']),
  lado_nome: z.string(),
  segmento: z.string(),
  segmento_nome: z.string(),
  instrumento_id: z.string().nullable(),
  ativo: z.string(),
  emissor: z.string().nullable(),
  valor: z.number(),
  situacao: z.enum(['em_andamento', 'concluida', 'reprovada', 'cancelada']),
  situacao_nome: z.string(),
  base: baseSchema,
  exige_comite: z.boolean(),
  solicitada_em: z.string(),
  encerrada_em: z.string().nullable(),
  etapa_atual: z.string().nullable(),
  etapa_atual_nome: z.string().nullable(),
  aprovada_em: z.string().nullable(),
  ressalvas: z.array(z.string()),
  etapas: z.array(stageSchema),
  atividade: taskSchema,
};

export const operationListSchema = z.object({
  operacoes: z.array(z.object({ ...summaryShape, solicitada_por: z.string().nullable() })),
  hoje: z.string(),
});
export type OperationSummary = z.infer<typeof operationListSchema>['operacoes'][number];

export const impactSchema = z.object({
  baseDate: z.string().nullable(),
  frozenAt: z.string(),
  engineVersion: z.string(),
  netWorthBefore: z.number(),
  netWorthAfter: z.number(),
  netCashImpact: z.number(),
  metrics: z.array(
    z.object({ label: z.string(), before: z.number(), after: z.number(), unit: z.string() })
  ),
  compliance: z.array(
    z.object({
      name: z.string(),
      source: z.string(),
      severity: z.string(),
      limitPct: z.number(),
      direction: z.string(),
      before: z.number(),
      after: z.number(),
      okAfter: z.boolean(),
    })
  ),
  alerts: z.array(z.object({ id: z.string(), level: z.string(), message: z.string() })),
});
export type FrozenImpact = z.infer<typeof impactSchema>;

const bookingSchema = z.object({
  boleta_id: z.string(),
  data_operacao: z.string().nullable(),
  descricao: z.string(),
  quantidade: z.number().nullable(),
  /** O valor bruto da boleta: quantidade × preço. */
  valor: z.number(),
});

export const operationDetailSchema = z.object({
  operacao: z.object({
    ...summaryShape,
    instrumento_nome: z.string().nullable(),
    indexador: z.string().nullable(),
    quantidade: z.number().nullable(),
    preco: z.number().nullable(),
    taxa: z.number().nullable(),
    vencimento: z.string().nullable(),
    tese: z.string(),
    idade_da_carteira_dias: z.number().nullable(),
    item_ata: z
      .object({
        id: z.string(),
        ata_id: z.string(),
        ata_titulo: z.string(),
        ata_versao: z.number(),
        data_reuniao: z.string().nullable(),
        ativo: z.string(),
        valor_maximo: z.number(),
      })
      .nullable(),
    trilha: z.array(
      z.object({
        id: z.string(),
        tipo: z.string(),
        tipo_nome: z.string(),
        resultado: z.string().nullable(),
        resultado_nome: z.string().nullable(),
        parecer: z.string().nullable(),
        aprovada_em: z.string().nullable(),
        impacto: impactSchema.nullable(),
        ordem: z
          .object({
            data: z.string().nullable(),
            quantidade: z.number().nullable(),
            preco: z.number().nullable(),
            contraparte: z.string().nullable(),
          })
          .nullable(),
        boletas: z.array(bookingSchema.extend({ cancelada: z.boolean() })),
        situacao_depois: z.string(),
        registrado_por: z.string().nullable(),
        registrado_em: z.string(),
      })
    ),
    itens_disponiveis: z.array(
      z.object({
        id: z.string(),
        ata_id: z.string(),
        ata_titulo: z.string(),
        ata_versao: z.number(),
        data_reuniao: z.string().nullable(),
        ativo: z.string(),
        instrumento_id: z.string().nullable(),
        valor_maximo: z.number(),
      })
    ),
    boletas_candidatas: z.array(bookingSchema.extend({ instrumento_nome: z.string().nullable() })),
  }),
});
export type OperationDetail = z.infer<typeof operationDetailSchema>['operacao'];

export const classOptionsSchema = z.object({
  classes: z.array(
    z.object({
      classe_id: z.string(),
      classe_nome: z.string(),
      fundo_id: z.string(),
      fundo_cnpj: z.string(),
      fundo_nome: z.string(),
      data_base: z.string().nullable(),
      pl: z.number().nullable(),
    })
  ),
});
export type ClassOption = z.infer<typeof classOptionsSchema>['classes'][number];

export const previewSchema = z.object({
  previa: z.object({
    fundo_nome: z.string(),
    classe_nome: z.string(),
    data_base: z.string().nullable(),
    idade_da_carteira_dias: z.number().nullable(),
    fonte: z.string().nullable(),
    pl: z.number().nullable(),
    pct_pl: z.number().nullable(),
  }),
});
export type Preview = z.infer<typeof previewSchema>['previa'];

export const idResponseSchema = z.object({ operacao: z.object({ id: z.string() }) });
export const minuteIdSchema = z.object({ ata: z.object({ id: z.string() }) });

export const instrumentSearchSchema = z.object({
  instrumentos: z.array(
    z.object({
      id: z.string(),
      nome: z.string(),
      categoria: z.string(),
      identificadores: z.array(z.object({ tipo: z.string(), valor: z.string() })),
    })
  ),
});

/* ------------------------------------ formulários ------------------------------------ */

export const newOperationFormSchema = z.object({
  classe_id: z.string().min(1, 'Escolha o fundo e a subclasse'),
  lado: z.enum(['compra', 'venda']),
  segmento: z.enum([
    'credito_privado',
    'titulos_publicos',
    'fundos',
    'renda_variavel',
    'imoveis',
    'caixa',
  ]),
  levar_ao_comite: z.boolean(),
  instrumento_id: z.string().nullable(),
  ativo: z.string().trim().min(1, 'Diga o ativo').max(200),
  emissor: z.string().trim().max(200).nullable(),
  indexador: z.string().trim().max(40).nullable(),
  valor: z.number({ message: 'Informe o valor' }).positive('O valor tem de ser positivo'),
  quantidade: z.number().positive('A quantidade tem de ser positiva').nullable(),
  preco: z.number().positive('O preço tem de ser positivo').nullable(),
  taxa: z.number().min(0, 'A taxa não pode ser negativa').nullable(),
  vencimento: z.string().nullable(),
  tese: z.string().trim().min(1, 'Escreva a tese').max(4000),
});
export type NewOperationForm = z.infer<typeof newOperationFormSchema>;

/* ------------------------------------ comitê ------------------------------------ */

const esgSchema = z.object({
  pillar: z.enum(['ambiental', 'social', 'governanca']),
  analisado: z.boolean(),
  evidencia: z.string().nullable(),
  label: z.string().optional(),
  factorTitle: z.string().optional(),
  factor: z.string().optional(),
  mitigation: z.string().optional(),
});
export type EsgReview = z.infer<typeof esgSchema>;

export const minuteListSchema = z.object({
  atas: z.array(
    z.object({
      id: z.string(),
      fundo_id: z.string(),
      fundo_nome: z.string(),
      data_reuniao: z.string().nullable(),
      titulo: z.string(),
      situacao: z.enum(['rascunho', 'fechada', 'substituida']),
      situacao_nome: z.string(),
      decisao: z.string().nullable(),
      decisao_nome: z.string().nullable(),
      versao: z.number(),
      sistema_anterior: z.boolean(),
      esg_resumo: z.string(),
      itens: z.number(),
      itens_usados: z.number(),
      valor_total: z.number(),
    })
  ),
});
export type MinuteSummary = z.infer<typeof minuteListSchema>['atas'][number];

export const minuteDetailSchema = z.object({
  ata: z.object({
    id: z.string(),
    fundo_id: z.string(),
    fundo_nome: z.string(),
    data_reuniao: z.string().nullable(),
    titulo: z.string(),
    pauta: z.string().nullable(),
    situacao: z.enum(['rascunho', 'fechada', 'substituida']),
    situacao_nome: z.string(),
    decisao: z.string().nullable(),
    decisao_nome: z.string().nullable(),
    condicoes: z.string().nullable(),
    notas: z.string().nullable(),
    versao: z.number(),
    corrige: z.object({ id: z.string(), versao: z.number() }).nullable(),
    corrigida_por: z
      .object({ id: z.string(), versao: z.number(), situacao: z.string() })
      .nullable(),
    sistema_anterior: z.boolean(),
    esg: z.array(esgSchema),
    esg_resumo: z.string(),
    esg_pendente_para_aprovar: z.boolean(),
    impacto: impactSchema.nullable(),
    itens: z.array(
      z.object({
        id: z.string(),
        lado: z.enum(['compra', 'venda']),
        lado_nome: z.string(),
        instrumento_id: z.string().nullable(),
        instrumento_nome: z.string().nullable(),
        ativo: z.string(),
        valor_maximo: z.number(),
        observacao: z.string().nullable(),
        operacao: z.object({ id: z.string(), situacao: z.string() }).nullable(),
      })
    ),
    votos: z.array(
      z.object({
        usuario_id: z.string(),
        nome: z.string(),
        papel: z.string(),
        voto: z.enum(['favoravel', 'contrario', 'abstencao']),
        voto_nome: z.string(),
        observacao: z.string().nullable(),
      })
    ),
    quorum: z.object({ aprovar: z.array(z.string()), reprovar: z.array(z.string()) }),
    criada_em: z.string(),
    fechada_em: z.string().nullable(),
    criada_por: z.string().nullable(),
    fechada_por: z.string().nullable(),
  }),
  esg_introducao: z.string(),
});
export type MinuteDetail = z.infer<typeof minuteDetailSchema>['ata'];

export const votersSchema = z.object({
  participantes: z.array(
    z.object({ id: z.string(), nome: z.string(), papeis: z.array(z.string()) })
  ),
});
export type Voter = z.infer<typeof votersSchema>['participantes'][number];

export interface MinutePatch {
  titulo?: string;
  data_reuniao?: string;
  pauta?: string | null;
  condicoes?: string | null;
  notas?: string | null;
  esg?: { pillar: string; analisado: boolean; evidencia: string | null }[];
  itens?: {
    lado: 'compra' | 'venda';
    instrumento_id: string | null;
    ativo: string;
    valor_maximo: number;
    observacao: string | null;
  }[];
  votos?: {
    usuario_id: string;
    papel: string;
    voto: 'favoravel' | 'contrario' | 'abstencao';
    observacao: string | null;
  }[];
}

/* ------------------------------------ boletas ------------------------------------ */

const boletaSchema = z.object({
  id: z.string(),
  tipo: z.enum(['compra', 'venda']),
  tipo_nome: z.string(),
  data_operacao: z.string(),
  data_liquidacao: z.string(),
  liquidacao: z.enum(['liquidada', 'a_liquidar']),
  liquidacao_nome: z.string(),
  fundo_id: z.string(),
  fundo_nome: z.string(),
  classe_id: z.string(),
  classe_nome: z.string().nullable(),
  instrumento_id: z.string().nullable(),
  instrumento_nome: z.string().nullable(),
  descricao: z.string(),
  quantidade: z.number(),
  preco_unitario: z.number(),
  custos: z.number(),
  valor_bruto: z.number(),
  /** O líquido: bruto + custos na compra, bruto − custos na venda. */
  valor: z.number(),
  contraparte: z.string().nullable(),
  origem: z.enum(['manual', 'leitura_do_xml']),
  origem_nome: z.string(),
  documento: z.object({ tipo_nome: z.string(), numero: z.string().nullable() }).nullable(),
  vinculo: z.enum(['ligada', 'sem_operacao', 'cancelada']),
  vinculo_nome: z.string(),
  situacao: z.enum(['registrada', 'cumprida', 'cancelada']),
  /** Só a boleta registrada se corrige. */
  editavel: z.boolean(),
  /** Quantas correções a boleta já teve. */
  revisoes: z.number(),
  operacao: z
    .object({
      id: z.string(),
      lado_nome: z.string(),
      ativo: z.string(),
      situacao_nome: z.string(),
    })
    .nullable(),
});

export const boletaBoardSchema = z.object({
  periodo: z.object({ de: z.string(), ate: z.string() }),
  hoje: z.string(),
  limitado: z.boolean(),
  resumo: z.object({
    boletas: z.number(),
    sem_operacao: z.number(),
    a_liquidar: z.number(),
    canceladas: z.number(),
  }),
  boletas: z.array(boletaSchema),
});
export type BoletaBoard = z.infer<typeof boletaBoardSchema>;
export type BoardBoleta = BoletaBoard['boletas'][number];

/* ------------------------------------ pareceres do gestor ------------------------------------ */

const opinionShape = {
  id: z.string(),
  fundo_id: z.string(),
  fundo_nome: z.string(),
  titulo: z.string(),
  situacao: z.enum(['solicitado', 'assinado', 'cancelado']),
  situacao_nome: z.string(),
  pedido: z.string().nullable(),
  tem_texto: z.boolean(),
  boleta: z
    .object({
      id: z.string(),
      descricao: z.string(),
      tipo: z.string(),
      data_operacao: z.string().nullable(),
    })
    .nullable(),
  operacao: z.object({ id: z.string(), ativo: z.string(), lado_nome: z.string() }).nullable(),
  solicitado_por: z.string().nullable(),
  solicitado_em: z.string(),
  atualizado_em: z.string().nullable(),
  assinado_por: z.string().nullable(),
  assinado_em: z.string().nullable(),
  cancelado_por: z.string().nullable(),
  cancelado_em: z.string().nullable(),
  motivo_cancelamento: z.string().nullable(),
};

export const opinionListSchema = z.object({ pareceres: z.array(z.object(opinionShape)) });
export type OpinionSummary = z.infer<typeof opinionListSchema>['pareceres'][number];

export const opinionDetailSchema = z.object({
  parecer: z.object({ ...opinionShape, conteudo: z.string().nullable() }),
});
export type OpinionDetail = z.infer<typeof opinionDetailSchema>['parecer'];

export const opinionIdSchema = z.object({ parecer: z.object({ id: z.string() }) });

export interface NewOpinionForm {
  fundo_id: string | null;
  boleta_id: string | null;
  operacao_id: string | null;
  titulo: string | null;
  observacao: string | null;
}
