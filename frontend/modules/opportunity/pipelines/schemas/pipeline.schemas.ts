import { z } from 'zod';

/** Os funis de Oportunidades (`/opportunity/pipelines`). A tela só mostra o que a API calcula. */

export const AREAS = ['investment_solutions', 'discricionarios', 'investidores'] as const;
export type Area = (typeof AREAS)[number];

/** A etapa depende do funil da área (fundos ou investidores); a lista vem da API. */
export type Stage = string;

const ref = z.object({ id: z.string(), nome: z.string().nullable() });

const named = z.object({ id: z.string(), nome: z.string() });

export const optionsSchema = z.object({
  tipos_documento: z.array(named),
  papeis: z.array(named),
  pareceres: z.array(named),
  tipos_classe: z.array(named),
  funis: z.array(
    z.object({
      area: z.enum(AREAS),
      nome: z.string(),
      etapas: z.array(z.object({ id: z.string(), nome: z.string() })),
      sucesso: z.string(),
      perda: z.string(),
      /** A etapa em que o fundo aprovado segue para a estruturação (só o funil de fundos). */
      aprovacao: z.string().nullable(),
    })
  ),
  /** As filas de Atividades que podem responder por uma oportunidade de fundo. */
  filas: z.array(named),
  /** Para onde se atribui a oportunidade ao longo do funil: a fila de qualquer área. */
  filas_atribuicao: z.array(named),
  fundos: z.array(
    z.object({
      id: z.string(),
      nome: z.string(),
      classes: z.array(z.object({ id: z.string(), nome: z.string() })),
    })
  ),
  usuarios: z.array(z.object({ id: z.string(), nome: z.string() })),
});
export type PipelineOptions = z.infer<typeof optionsSchema>;

/** A busca de relações do cadastro de Relações com Investidores (`/investor-relations/search`). */
export const partySearchSchema = z.object({
  relacoes: z.array(
    z.object({ id: z.string(), nome: z.string(), documento: z.string().nullable() })
  ),
});

export const peopleSchema = z.object({
  pessoas: z.array(
    z.object({
      id: z.string(),
      nome: z.string(),
      tipo: z.string(),
      documento: z.string().nullable(),
    })
  ),
});

const opportunityItem = z.object({
  id: z.string(),
  titulo: z.string(),
  etapa: z.string(),
  etapa_nome: z.string(),
  pessoa: ref.nullable(),
  /** Funil de investidores: a relação do cadastro de Relações com Investidores. */
  parte: ref.nullable().optional(),
  cliente: z.string().nullable(),
  fundo: ref.nullable(),
  produto: z.string().nullable(),
  valor_esperado: z.number().nullable(),
  probabilidade_pct: z.number().nullable(),
  previsao_fechamento: z.string().nullable(),
  responsavel: z.string().nullable(),
  fila: z.string().nullable(),
  motivo_perda: z.string().nullable(),
  atualizada_em: z.string(),
});
export type OpportunityItem = z.infer<typeof opportunityItem>;

export const opportunityListSchema = z.object({
  funil: z.object({
    etapas: z.array(
      z.object({ id: z.string(), nome: z.string(), quantidade: z.number(), valor: z.number() })
    ),
    abertas: z.number(),
    valor_aberto: z.number(),
    valor_ponderado: z.number(),
    abertas_sem_valor: z.number(),
  }),
  oportunidades: z.array(opportunityItem),
});
export type OpportunityList = z.infer<typeof opportunityListSchema>;

export const documentSchema = z.object({
  id: z.string(),
  origem: z.enum(['oportunidade', 'estruturacao', 'ativo']),
  tipo: z.string(),
  tipo_nome: z.string(),
  titulo: z.string(),
  arquivo: z.string(),
  tamanho: z.number(),
  enviado_por: z.string().nullable(),
  enviado_em: z.string(),
  retirado_em: z.string().nullable(),
  retirado_por: z.string().nullable(),
  motivo_retirada: z.string().nullable(),
});
export type PipelineDocument = z.infer<typeof documentSchema>;

const participantSchema = z.object({
  id: z.string(),
  origem: z.enum(['oportunidade', 'estruturacao']),
  papel: z.string(),
  papel_nome: z.string(),
  pessoa: z.object({
    id: z.string(),
    nome: z.string().nullable(),
    documento: z.string().nullable(),
  }),
  observacoes: z.string().nullable(),
  incluido_em: z.string(),
});
export type Participant = z.infer<typeof participantSchema>;

const viabilitySchema = z.object({
  id: z.string(),
  valor_alvo: z.number().nullable(),
  retorno_esperado: z.number().nullable(),
  base_retorno: z.string().nullable(),
  taxa_gestao: z.number().nullable(),
  prazo_meses: z.number().nullable(),
  parecer: z.string(),
  parecer_nome: z.string(),
  justificativa: z.string(),
  estudo_id: z.string().nullable(),
  publico_alvo: z.string().nullable(),
  taxa_administracao: z.number().nullable(),
  taxa_performance: z.number().nullable(),
  subordinacao_pct: z.number().nullable(),
  captacao_minima: z.number().nullable(),
  liquidez: z.string().nullable(),
  lastro_garantias: z.string().nullable(),
  classes: z.array(
    z.object({
      id: z.string(),
      nome: z.string(),
      tipo: z.string(),
      tipo_nome: z.string(),
      valor_alvo: z.number().nullable(),
      retorno_esperado: z.number().nullable(),
      base_retorno: z.string().nullable(),
    })
  ),
  registrada_por: z.string().nullable(),
  registrada_em: z.string(),
});
export type Viability = z.infer<typeof viabilitySchema>;

export const opportunityDetailSchema = z.object({
  oportunidade: z.object({
    id: z.string(),
    area: z.enum(AREAS),
    titulo: z.string(),
    etapa: z.string(),
    etapa_nome: z.string(),
    pessoa: ref.nullable(),
    parte: ref.nullable().optional(),
    cliente: z.string().nullable(),
    fundo: ref.nullable(),
    produto: z.string().nullable(),
    valor_esperado: z.number().nullable(),
    probabilidade_pct: z.number().nullable(),
    previsao_fechamento: z.string().nullable(),
    responsavel: ref.nullable(),
    /** A fila de Atividades que recebeu a oportunidade de fundo, se foi entregue a uma. */
    fila: named.nullable(),
    motivo_perda: z.string().nullable(),
    observacoes: z.string().nullable(),
    criada_em: z.string(),
    fechada_em: z.string().nullable(),
    estruturacoes: z.array(z.object({ id: z.string(), nome: z.string(), situacao: z.string() })),
    viabilidades: z.array(viabilitySchema),
    documentos: z.array(documentSchema),
    participantes: z.array(participantSchema),
    criterios: z.array(
      z.object({
        etapa: z.string(),
        itens: z.array(z.object({ id: z.string(), nome: z.string(), cumprido: z.boolean() })),
      })
    ),
    /** A decisão do Comitê de Produtos (a aprovação da etapa `comite`), se já foi dada. */
    aprovacao: z
      .object({ data_comite: z.string().nullable(), aprovado_por: z.string().nullable() })
      .nullable(),
    /** O que cada etapa do funil de fundos pede: informações, aprovações e checklist. */
    requisitos: z.array(
      z.object({
        etapa: z.string(),
        informacoes: z.array(
          z.object({
            id: z.string(),
            nome: z.string(),
            cumprido: z.boolean(),
          })
        ),
        aprovacoes: z.array(
          z.object({
            id: z.string(),
            nome: z.string(),
            registro: z
              .object({
                id: z.string(),
                aprovador: z.string().nullable(),
                data: z.string().nullable(),
                nota: z.string().nullable(),
                registrada_por: z.string().nullable(),
              })
              .nullable(),
            /** O pedido aberto em Atividades › Aprovações, aguardando o designado. */
            pedido: z
              .object({
                id: z.string(),
                aprovador_id: z.string().nullable(),
                aprovador: z.string().nullable(),
                pedido_em: z.string(),
              })
              .nullable(),
          })
        ),
        checklist: z.array(
          z.object({
            id: z.string(),
            nome: z.string(),
            feito: z.boolean(),
            feito_por: z.string().nullable(),
            feito_em: z.string().nullable(),
          })
        ),
      })
    ),
    historico: z.array(
      z.object({
        de: z.string().nullable(),
        de_nome: z.string().nullable(),
        para: z.string(),
        para_nome: z.string(),
        nota: z.string().nullable(),
        por: z.string().nullable(),
        em: z.string(),
      })
    ),
  }),
});
export type OpportunityDetail = z.infer<typeof opportunityDetailSchema>['oportunidade'];

const progress = z.object({
  total: z.number(),
  concluidas: z.number(),
  pct: z.number(),
  fase_atual: z.string().nullable(),
});

export const structuringListSchema = z.object({
  fundos: z.array(
    z.object({
      id: z.string(),
      nome: z.string(),
      tipo: z.string(),
      situacao: z.string(),
      /** Como saiu da etapa (só no histórico): concluída, reprovada ou retirada (voltou de etapa). */
      desfecho: z.enum(['concluida', 'reprovada', 'retirada']).nullable(),
      encerrado_em: z.string().nullable(),
      montante_alvo: z.number().nullable(),
      responsavel: z.string().nullable(),
      fundo_cadastro: ref.nullable(),
      progresso: progress,
      atrasadas: z.number(),
      criado_em: z.string(),
    })
  ),
});
export type StructuringItem = z.infer<typeof structuringListSchema>['fundos'][number];

export const structuringDetailSchema = z.object({
  estruturacao: z.object({
    id: z.string(),
    area: z.enum(AREAS),
    nome: z.string(),
    tipo: z.string(),
    situacao: z.string(),
    montante_alvo: z.number().nullable(),
    responsavel: ref.nullable(),
    oportunidade_id: z.string().nullable(),
    oportunidade: z.object({ id: z.string(), titulo: z.string() }).nullable(),
    documentos: z.array(documentSchema),
    participantes: z.array(participantSchema),
    hoje: z.string(),
    fundo_cadastro: ref.nullable(),
    progresso: progress,
    atividades: z.array(
      z.object({
        id: z.string(),
        fase_ordem: z.number(),
        fase: z.string(),
        etapa_ordem: z.number(),
        etapa: z.string(),
        ordem: z.number(),
        titulo: z.string(),
        situacao: z.enum(['pendente', 'concluida']),
        responsavel: ref.nullable(),
        prazo: z.string().nullable(),
        atrasada: z.boolean(),
        concluida_em: z.string().nullable(),
        concluida_por: z.string().nullable(),
      })
    ),
  }),
});
export type StructuringDetail = z.infer<typeof structuringDetailSchema>['estruturacao'];

export const readingSchema = z.object({
  etapas: z.array(
    z.object({
      id: z.string(),
      nome: z.string(),
      passagens: z.number(),
      dias_medios: z.number().nullable(),
      agora: z.number(),
    })
  ),
  sucesso: z.number(),
  perda: z.number(),
  taxa_sucesso: z.number().nullable(),
  motivos_perda: z.array(z.object({ motivo: z.string(), quantidade: z.number() })),
});
export type FunnelReading = z.infer<typeof readingSchema>;
