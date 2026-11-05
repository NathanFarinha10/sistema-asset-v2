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

export const assetListResponseSchema = z.object({
  data: z.string(),
  ativos: z.array(z.object({ ...instrumentFields, ...summaryFields })),
  sem_cadastro: z.object({ linhas: z.number(), valor: z.number(), carteiras: z.number() }),
});
export type AssetList = z.infer<typeof assetListResponseSchema>;
export type AssetRow = AssetList['ativos'][number];

export const assetDetailResponseSchema = z.object({
  data: z.string(),
  ativo: z.object({
    ...instrumentFields,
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
