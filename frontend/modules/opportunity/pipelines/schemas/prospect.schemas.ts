import { z } from 'zod';

import { documentSchema } from './pipeline.schemas';

/**
 * Oportunidades › Novos Ativos (`/opportunity/pipelines/prospects`): o fluxo único de análise e a
 * ficha de cada classe de ativo. A tela só mostra o que a API calcula.
 */

export const ASSET_CLASSES = [
  'renda_fixa',
  'credito_privado',
  'acoes',
  'ativos_reais',
  'private_equity',
  'multiestrategia',
  'caixa',
  'derivativos',
] as const;
export type AssetClass = (typeof ASSET_CLASSES)[number];

const named = z.object({ id: z.string(), nome: z.string() });

const fieldTypes = [
  'text',
  'longtext',
  'date',
  'integer',
  'decimal',
  'percent',
  'money',
  'enum',
  'boolean',
] as const;

const classOption = z.object({
  id: z.enum(ASSET_CLASSES),
  nome: z.string(),
  categorias: z.array(named),
  contraparte: z.string(),
  codigo: z.string(),
  /** Dos campos gerais, os que a classe usa: indexador, taxa e vencimento. */
  campos_gerais: z.array(z.enum(['indexador', 'taxa', 'vencimento'])),
  /** O que a aprovação exige, além da contraparte e do valor. */
  obrigatorios: z.array(z.string()),
  /** Os campos próprios da ficha da classe. */
  campos: z.array(
    z.object({
      chave: z.string(),
      nome: z.string(),
      tipo: z.enum(fieldTypes),
      opcoes: z.array(named).nullable(),
    })
  ),
});
export type ClassOption = z.infer<typeof classOption>;
export type FichaField = ClassOption['campos'][number];

export const classesSchema = z.object({
  classes: z.array(classOption),
  etapas: z.array(
    z.object({ id: z.string(), nome: z.string(), coluna: z.boolean(), parecer: z.boolean() })
  ),
  sucesso: z.string(),
  perda: z.string(),
  resultados: z.array(named),
});
export type ProspectClasses = z.infer<typeof classesSchema>;

const prospectItem = z.object({
  id: z.string(),
  titulo: z.string(),
  classe: z.enum(ASSET_CLASSES),
  classe_nome: z.string(),
  categoria: z.string(),
  categoria_nome: z.string(),
  contraparte: z.string().nullable(),
  etapa: z.string(),
  etapa_nome: z.string(),
  valor: z.number().nullable(),
  indexador: z.string().nullable(),
  taxa: z.number().nullable(),
  vencimento: z.string().nullable(),
  /** Quem responde; no ativo entregue a uma fila, quem puxou o item. */
  responsavel: z.string().nullable(),
  /** A fila que recebeu o ativo, enquanto ninguém puxou o item. */
  fila: z.string().nullable(),
  pareceres: z.object({ registrados: z.number(), total: z.number() }),
  motivo_reprovacao: z.string().nullable(),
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
    aprovados: total,
    reprovados: total,
    em_analise: z.number(),
    valor_em_analise: z.number(),
  }),
  ativos: z.array(prospectItem),
});
export type ProspectList = z.infer<typeof prospectListSchema>;

export const fichaValue = z.union([z.string(), z.number(), z.boolean()]);

export const prospectDetailSchema = z.object({
  ativo: z.object({
    id: z.string(),
    classe: z.enum(ASSET_CLASSES),
    classe_nome: z.string(),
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
    ficha: z.record(z.string(), fichaValue),
    mesa: z.string().nullable(),
    responsavel: z.object({ id: z.string(), nome: z.string().nullable() }).nullable(),
    fila: z.object({ id: z.string(), nome: z.string() }).nullable(),
    etapa: z.string(),
    etapa_nome: z.string(),
    motivo_reprovacao: z.string().nullable(),
    recomendacao: z.string().nullable(),
    observacoes: z.string().nullable(),
    instrumento: z.object({ id: z.string(), nome: z.string().nullable() }).nullable(),
    operacao: z.object({ id: z.string(), situacao: z.string(), ativo: z.string() }).nullable(),
    criado_em: z.string(),
    fechado_em: z.string().nullable(),
    pareceres: z.array(
      z.object({
        id: z.string(),
        etapa: z.string(),
        etapa_nome: z.string(),
        resultado: z.string(),
        resultado_nome: z.string(),
        texto: z.string(),
        por: z.string().nullable(),
        em: z.string(),
        vigente: z.boolean(),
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
