import { z } from 'zod';

/** Os funis de Oportunidades (`/opportunity/pipelines`). A tela só mostra o que a API calcula. */

export const AREAS = ['investment_solutions', 'discricionarios', 'investidores'] as const;
export type Area = (typeof AREAS)[number];

/** A etapa depende do funil da área (fundos ou investidores); a lista vem da API. */
export type Stage = string;

const ref = z.object({ id: z.string(), nome: z.string().nullable() });

export const optionsSchema = z.object({
  funis: z.array(
    z.object({
      area: z.enum(AREAS),
      nome: z.string(),
      etapas: z.array(z.object({ id: z.string(), nome: z.string() })),
      sucesso: z.string(),
      perda: z.string(),
    })
  ),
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
  fundo: ref.nullable(),
  produto: z.string().nullable(),
  valor_esperado: z.number().nullable(),
  probabilidade_pct: z.number().nullable(),
  previsao_fechamento: z.string().nullable(),
  responsavel: z.string().nullable(),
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

export const opportunityDetailSchema = z.object({
  oportunidade: z.object({
    id: z.string(),
    area: z.enum(AREAS),
    titulo: z.string(),
    etapa: z.string(),
    etapa_nome: z.string(),
    pessoa: ref.nullable(),
    fundo: ref.nullable(),
    produto: z.string().nullable(),
    valor_esperado: z.number().nullable(),
    probabilidade_pct: z.number().nullable(),
    previsao_fechamento: z.string().nullable(),
    responsavel: ref.nullable(),
    motivo_perda: z.string().nullable(),
    observacoes: z.string().nullable(),
    criada_em: z.string(),
    fechada_em: z.string().nullable(),
    estruturacoes: z.array(z.object({ id: z.string(), nome: z.string(), situacao: z.string() })),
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
      montante_alvo: z.number().nullable(),
      responsavel: z.string().nullable(),
      fundo_cadastro: ref.nullable(),
      progresso: progress,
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
        concluida_em: z.string().nullable(),
        concluida_por: z.string().nullable(),
      })
    ),
  }),
});
export type StructuringDetail = z.infer<typeof structuringDetailSchema>['estruturacao'];

export const operationalSchema = z.object({
  pl_total: z.number(),
  sem_carteira: z.number(),
  fundos: z.array(
    z.object({
      id: z.string(),
      fundo_id: z.string(),
      fundo: z.string().nullable(),
      pl: z.number().nullable(),
      data_carteira: z.string().nullable(),
      observacoes: z.string().nullable(),
      marcado_por: z.string().nullable(),
      marcado_em: z.string(),
      meta: z
        .object({
          id: z.string(),
          valor: z.number(),
          prazo: z.string().nullable(),
          cobertura: z.number().nullable(),
          falta: z.number().nullable(),
        })
        .nullable(),
    })
  ),
});
export type OperationalList = z.infer<typeof operationalSchema>;
