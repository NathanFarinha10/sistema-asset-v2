import { z } from 'zod';

import { documentSchema } from './pipeline.schemas';

/**
 * Oportunidades › Novos Ativos (`/opportunity/pipelines/prospects`): as esteiras de análise por
 * tipo de ativo. A tela só mostra o que a API calcula.
 */

export const TRACKS = ['credito', 'fundos'] as const;
export type Track = (typeof TRACKS)[number];

const named = z.object({ id: z.string(), nome: z.string() });

export const tracksSchema = z.object({
  esteiras: z.array(
    z.object({
      id: z.enum(TRACKS),
      nome: z.string(),
      categorias: z.array(named),
      contraparte: z.string(),
      codigo: z.string(),
      etapas: z.array(
        z.object({
          id: z.string(),
          nome: z.string(),
          itens: z.number(),
          coluna: z.string().nullable(),
        })
      ),
      sucesso: z.string(),
      perda: z.string(),
    })
  ),
});
export type TrackOption = z.infer<typeof tracksSchema>['esteiras'][number];

const prospectItem = z.object({
  id: z.string(),
  titulo: z.string(),
  esteira: z.enum(TRACKS),
  esteira_nome: z.string(),
  categoria: z.string(),
  categoria_nome: z.string(),
  contraparte: z.string().nullable(),
  etapa: z.string(),
  etapa_nome: z.string(),
  /** A coluna do quadro único; as etapas finais (recomendado e descartado) não têm. */
  coluna: z.string().nullable(),
  valor: z.number().nullable(),
  indexador: z.string().nullable(),
  taxa: z.number().nullable(),
  vencimento: z.string().nullable(),
  responsavel: z.string().nullable(),
  checklist: z.object({ total: z.number(), resolvidos: z.number(), pct: z.number() }),
  motivo_descarte: z.string().nullable(),
  na_esteira: z.boolean(),
  atualizado_em: z.string(),
});
export type ProspectItem = z.infer<typeof prospectItem>;

const total = z.object({ quantidade: z.number(), valor: z.number() });

export const prospectListSchema = z.object({
  resumo: z.object({
    colunas: z.array(
      z.object({ id: z.string(), nome: z.string(), quantidade: z.number(), valor: z.number() })
    ),
    recomendados: total,
    descartados: total,
    em_analise: z.number(),
    valor_em_analise: z.number(),
  }),
  ativos: z.array(prospectItem),
});
export type ProspectList = z.infer<typeof prospectListSchema>;

export const prospectDetailSchema = z.object({
  ativo: z.object({
    id: z.string(),
    esteira: z.enum(TRACKS),
    titulo: z.string(),
    categoria: z.string(),
    categoria_nome: z.string(),
    contraparte: z.string().nullable(),
    contraparte_cnpj: z.string().nullable(),
    codigo: z.string().nullable(),
    indexador: z.string().nullable(),
    taxa: z.number().nullable(),
    vencimento: z.string().nullable(),
    valor: z.number().nullable(),
    mesa: z.string().nullable(),
    responsavel: z.object({ id: z.string(), nome: z.string().nullable() }).nullable(),
    etapa: z.string(),
    etapa_nome: z.string(),
    motivo_descarte: z.string().nullable(),
    recomendacao: z.string().nullable(),
    observacoes: z.string().nullable(),
    instrumento: z.object({ id: z.string(), nome: z.string().nullable() }).nullable(),
    operacao: z.object({ id: z.string(), situacao: z.string(), ativo: z.string() }).nullable(),
    criado_em: z.string(),
    fechado_em: z.string().nullable(),
    checklist_resumo: z.object({ total: z.number(), resolvidos: z.number(), pct: z.number() }),
    checklist: z.array(
      z.object({
        id: z.string(),
        etapa: z.string(),
        ordem: z.number(),
        titulo: z.string(),
        situacao: z.enum(['pendente', 'feito', 'nao_se_aplica']),
        nota: z.string().nullable(),
        por: z.string().nullable(),
        em: z.string().nullable(),
      })
    ),
    criterios: z.array(
      z.object({
        etapa: z.string(),
        itens: z.array(z.object({ id: z.string(), nome: z.string(), cumprido: z.boolean() })),
      })
    ),
    documentos: z.array(documentSchema),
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
export type ProspectDetail = z.infer<typeof prospectDetailSchema>['ativo'];

export const instrumentSearchSchema = z.object({
  instrumentos: z.array(z.object({ id: z.string(), nome: z.string(), categoria: z.string() })),
});
