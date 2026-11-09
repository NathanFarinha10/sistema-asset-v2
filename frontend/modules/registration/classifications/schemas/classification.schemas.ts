import { z } from 'zod';

/** Resposta de `/registration/classifications` (ADR 0012, fase 2), validada na borda. */

const node = z.object({
  id: z.string(),
  codigo: z.string(),
  eixo: z.string(),
  nome: z.string(),
  mae_id: z.string().nullable(),
  descricao: z.string().nullable(),
  ordem: z.number(),
  ativos: z.number(),
});
export type TaxonomyNode = z.infer<typeof node>;

export const classificationResponseSchema = z.object({
  eixos: z.array(z.object({ id: z.string(), label: z.string(), tree: z.boolean() })),
  nos: z.array(node),
  padroes: z.array(z.object({ categoria: z.string(), no_id: z.string() })),
  regras_de_mesa: z.array(z.object({ no_id: z.string(), mesa_id: z.string() })),
  mesas: z.array(z.object({ id: z.string(), slug: z.string(), nome: z.string() })),
  ativos: z.array(
    z.object({
      id: z.string(),
      nome: z.string(),
      categoria: z.string(),
      mesa_herdada: z.string().nullable(),
      classe_de_ativo_id: z.string().nullable(),
      origem: z.enum(['excecao_do_ativo', 'padrao_da_categoria']).nullable(),
    })
  ),
  excecoes: z.array(
    z.object({
      id: z.string(),
      instrumento_id: z.string(),
      eixo: z.string(),
      no_id: z.string(),
      observacao: z.string().nullable(),
      inicio: z.string(),
    })
  ),
  fundos: z.array(
    z.object({
      id: z.string(),
      cnpj: z.string(),
      nome: z.string(),
      tipo_anbima: z.string().nullable(),
      classes: z.array(z.object({ id: z.string(), nome: z.string() })),
    })
  ),
  mandatos: z.array(
    z.object({
      id: z.string(),
      fundo_id: z.string(),
      classe_id: z.string().nullable(),
      eixo: z.string(),
      no_id: z.string(),
    })
  ),
  excecoes_de_mesa: z.array(
    z.object({
      id: z.string(),
      fundo_id: z.string(),
      instrumento_id: z.string(),
      mesa_id: z.string(),
      observacao: z.string().nullable(),
      inicio: z.string(),
    })
  ),
});
export type Classification = z.infer<typeof classificationResponseSchema>;
export type Axis = Classification['eixos'][number];
export type ClassifiedAsset = Classification['ativos'][number];
