import { z } from 'zod';

/** Respostas de `/investment/assets` e do cadastro do instrumento, validadas na borda. */

const summaryFields = {
  valor: z.number(),
  quantidade: z.number().nullable(),
  fundos: z.number(),
  classes: z.number(),
  carteira_mais_antiga: z.string(),
  carteira_mais_nova: z.string(),
  tem_intra_fundo: z.boolean(),
};

const instrumentFields = {
  id: z.string(),
  nome: z.string().nullable(),
  categoria: z.string().nullable(),
  molde: z.string().nullable(),
  mesa: z.string().nullable(),
  emissor_cnpj: z.string().nullable(),
};

const classificationFields = {
  classe_de_ativo: z.string().nullable(),
  subclasse: z.string().nullable(),
  origem_da_classe: z.enum(['excecao_do_ativo', 'padrao_da_categoria']).nullable(),
};

export const assetListResponseSchema = z.object({
  data: z.string(),
  ativos: z.array(
    z.object({
      ...instrumentFields,
      ...summaryFields,
      ...classificationFields,
      mesas: z.array(z.string()),
    })
  ),
  sem_cadastro: z.object({ linhas: z.number(), valor: z.number(), carteiras: z.number() }),
});
export type AssetList = z.infer<typeof assetListResponseSchema>;
export type AssetRow = AssetList['ativos'][number];

export const assetDetailResponseSchema = z.object({
  data: z.string(),
  ativo: z.object({
    ...instrumentFields,
    ...classificationFields,
    resumo: z.object(summaryFields).nullable(),
    detentores: z.array(
      z.object({
        fundo_id: z.string(),
        fundo_nome: z.string(),
        classe_id: z.string(),
        classe_nome: z.string().nullable(),
        carteira_id: z.string(),
        data: z.string(),
        fonte: z.string(),
        descricao_na_carteira: z.string(),
        quantidade: z.number().nullable(),
        pu: z.number().nullable(),
        valor: z.number(),
        exposicao: z.string(),
        mesa: z.object({
          slug: z.string().nullable(),
          nome: z.string().nullable(),
          origem: z.enum(['excecao_da_posicao', 'regra_da_classe', 'herdado_do_ativo']).nullable(),
        }),
      })
    ),
  }),
});
export type AssetDetail = z.infer<typeof assetDetailResponseSchema>['ativo'];
export type AssetHolder = AssetDetail['detentores'][number];

/** O mínimo do cadastro do instrumento que a aba Cadastro mostra. */
export const instrumentRegistrySchema = z.object({
  instrumento: z.object({
    id: z.string(),
    nome: z.string(),
    categoria: z.string(),
    molde: z.string(),
    mesa: z.string(),
    emissor_cnpj: z.string().nullable(),
    observacoes: z.string().nullable(),
    vigente_desde: z.string().nullable(),
    identificadores: z.array(
      z.object({
        tipo: z.string(),
        valor: z.string(),
        fonte: z.string(),
        visto_desde: z.string().nullable(),
        visto_ate: z.string().nullable(),
      })
    ),
  }),
});
export type InstrumentRegistry = z.infer<typeof instrumentRegistrySchema>['instrumento'];

/** Resposta de `/investment/assets/desks` (catálogo: `exposicao_por_mesa`). */
export const deskExposureResponseSchema = z.object({
  exposicao: z.object({
    data: z.string(),
    janela: z.object({ de: z.string().nullable(), ate: z.string().nullable() }),
    mesas: z.array(
      z.object({
        mesa: z.string(),
        nome: z.string(),
        valor: z.number(),
        posicoes: z.number(),
        pct: z.number(),
      })
    ),
    sem_ativo: z.object({ linhas: z.number(), valor: z.number() }),
  }),
});
export type DeskExposure = z.infer<typeof deskExposureResponseSchema>['exposicao'];
