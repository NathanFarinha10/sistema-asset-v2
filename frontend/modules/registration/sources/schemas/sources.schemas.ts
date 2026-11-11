import { z } from 'zod';

/** Respostas de `/registration/sources`, validadas na borda. */

export const sourcesResponseSchema = z.object({
  fontes: z.array(
    z.object({
      id: z.string(),
      nome: z.string(),
      situacao: z.enum(['em_uso', 'prevista']),
      traz: z.string(),
      quando: z.string(),
      papel: z.string(),
      dono: z.string(),
      entrada: z.string(),
      leiaute: z.string(),
      identificadores: z.array(z.string()),
      precedencia: z.array(z.string()),
      saude: z.object({
        tipo: z.enum(['arquivos', 'coleta_de_mercado', 'nenhuma']),
        arquivos: z.number().nullable(),
        carteiras: z.number().nullable(),
        ultima_carteira: z.string().nullable(),
        ultima_chegada: z.string().nullable(),
        pendencias_abertas: z.number(),
        correspondencias: z.number(),
      }),
    })
  ),
});
export type SourceContract = z.infer<typeof sourcesResponseSchema>['fontes'][number];

export const correspondencesResponseSchema = z.object({
  correspondencias: z.array(
    z.object({
      id: z.string(),
      entidade_tipo: z.enum(['instrumento', 'fundo', 'classe']),
      entidade_id: z.string(),
      entidade_nome: z.string(),
      tipo: z.string(),
      valor: z.string(),
      fonte: z.string(),
      fonte_nome: z.string(),
      visto_desde: z.string().nullable(),
      visto_ate: z.string().nullable(),
      vigente_desde: z.string().nullable(),
    })
  ),
  por_fonte: z.array(
    z.object({ fonte: z.string(), nome: z.string(), correspondencias: z.number() })
  ),
  paginacao: z.object({
    pagina: z.number(),
    por_pagina: z.number(),
    total: z.number(),
    total_paginas: z.number(),
  }),
});
export type CorrespondencePage = z.infer<typeof correspondencesResponseSchema>;
export type Correspondence = CorrespondencePage['correspondencias'][number];
export type EntityType = Correspondence['entidade_tipo'];

export const unmatchedResponseSchema = z.object({
  linhas: z.array(
    z.object({
      item_fila_id: z.string(),
      situacao: z.string(),
      fundo: z.string().nullable(),
      mensagem: z.string().nullable(),
      data_posicao: z.string().nullable(),
      fonte_da_carteira: z.string().nullable(),
      fonte_da_carteira_nome: z.string().nullable(),
      arquivo: z.object({ id: z.string(), nome: z.string(), fonte_nome: z.string() }).nullable(),
      linha: z
        .object({
          ordem: z.number(),
          bloco: z.string(),
          codigo: z.string().nullable(),
          isin: z.string().nullable(),
          descricao: z.string(),
          emissor_cnpj: z.string().nullable(),
          valor: z.number(),
        })
        .nullable(),
      identificadores: z.array(z.object({ tipo: z.string(), valor: z.string() })),
      em_disputa: z.array(z.object({ id: z.string(), nome: z.string() })),
      ja_casou_com: z.string().nullable(),
    })
  ),
});
export type UnmatchedLine = z.infer<typeof unmatchedResponseSchema>['linhas'][number];

/** O que o seletor de entidade precisa dos cadastros de instrumentos e de fundos. */
export const instrumentOptionsSchema = z.object({
  instrumentos: z.array(
    z.object({
      id: z.string(),
      nome: z.string(),
      identificadores: z.array(z.object({ valor: z.string() })),
    })
  ),
});
export const fundOptionsSchema = z.object({
  fundos: z.array(z.object({ id: z.string(), nome: z.string() })),
});
export const fundClassesSchema = z.object({
  fundo: z.object({
    classes: z.array(z.object({ id: z.string(), nome: z.string(), encerrada: z.boolean() })),
  }),
});
