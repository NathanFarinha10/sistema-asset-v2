import { z } from 'zod';

/** Respostas e corpos de `/investment/prices` (preço de cada ativo, de qual fonte e com que marca). */

/** As marcas que a tela conhece; a API pode trazer outra, que a tela mostra pelo código. */
export const PRICE_MARKS = ['sem_preco', 'antigo', 'fora_do_padrao', 'manual'] as const;

/** O preço escolhido e o anterior: o mesmo bloco na lista e no detalhe. */
const priceShape = {
  preco: z.number().nullable(),
  fonte: z.string().nullable(),
  data: z.string().nullable(),
  idade_dias: z.number().nullable(),
  preco_anterior: z.number().nullable(),
  fonte_anterior: z.string().nullable(),
  data_anterior: z.string().nullable(),
  /** Já em pontos percentuais (-0,79 é -0,79%). */
  variacao_pct: z.number().nullable(),
  marcas: z.array(z.string()),
};

const policy = z.object({
  versao_do_motor: z.string(),
  versao_da_politica: z.string(),
  precedencia: z.array(z.string()),
  precedencia_fundo_da_casa: z.array(z.string()),
  antigo_apos_dias: z.number(),
  variacao_limite_pct: z.number(),
  janela_dias: z.number(),
});
export type PricePolicy = z.infer<typeof policy>;

const totals = z.object({
  ativos: z.number(),
  com_preco: z.number(),
  sem_preco: z.number(),
  antigos: z.number(),
  fora_do_padrao: z.number(),
  manuais: z.number(),
});
export type PriceTotals = z.infer<typeof totals>;

const portfolio = z.object({
  classe_id: z.string(),
  fundo: z.string(),
  classe: z.string().nullable(),
  valor: z.number(),
});
export type PricePortfolio = z.infer<typeof portfolio>;

const priceAsset = z.object({
  instrumento_id: z.string(),
  nome: z.string(),
  categoria: z.string().nullable(),
  fundo_da_casa: z.boolean(),
  ...priceShape,
  valor_nas_carteiras: z.number().nullable(),
  carteiras: z.array(portfolio),
});
export type PriceAsset = z.infer<typeof priceAsset>;

export const pricesResponseSchema = z.object({
  precos: z.object({
    data: z.string(),
    politica: policy,
    carteiras: z.number(),
    totais: totals,
    linhas_sem_cadastro: z.object({ quantidade: z.number(), valor: z.number() }),
    pedidos_pendentes: z.number(),
    ativos: z.array(priceAsset),
  }),
});
export type PricesOverview = z.infer<typeof pricesResponseSchema>['precos'];

const observation = z.object({
  data: z.string(),
  fonte: z.string(),
  preco: z.number(),
  fundo: z.string().nullable(),
  classe: z.string().nullable(),
  referencia: z.string().nullable(),
});
export type PriceObservation = z.infer<typeof observation>;

const manualPrice = z.object({
  id: z.string(),
  data: z.string(),
  preco: z.number(),
  motivo: z.string(),
  pedido_por: z.string().nullable(),
  aprovado_por: z.string().nullable(),
  registrado_em: z.string(),
  anulado_em: z.string().nullable(),
  anulado_por: z.string().nullable(),
  motivo_da_anulacao: z.string().nullable(),
  pedido_de_anulacao_id: z.string().nullable(),
});
export type ManualPrice = z.infer<typeof manualPrice>;

const assetDetail = z.object({
  instrumento_id: z.string(),
  nome: z.string(),
  categoria: z.string().nullable(),
  fundo_da_casa: z.boolean(),
  data_referencia: z.string(),
  ...priceShape,
  observacoes: z.array(observation),
  precos_manuais: z.array(manualPrice),
});
export type PriceAssetDetail = z.infer<typeof assetDetail>;

export const assetDetailResponseSchema = z.object({ ativo: assetDetail });

/** `POST /manual` e `POST /manual/:id/annul`: 202 com o pedido aberto. */
export const requestResponseSchema = z.object({ pedido_id: z.string() });

/** Corpos: validam o que a tela monta antes de enviar. */
export const manualBodySchema = z.object({
  instrumento_id: z.string().min(1, 'Escolha o ativo.'),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data do preço.'),
  preco: z.number({ message: 'Informe o preço.' }).positive('O preço deve ser maior que zero.'),
  motivo: z.string().trim().min(10, 'Informe o motivo e a fonte (mínimo de 10 caracteres).'),
});
export type ManualBody = z.infer<typeof manualBodySchema>;

export const annulBodySchema = z.object({
  motivo: z.string().trim().min(10, 'Informe o motivo, com pelo menos 10 caracteres.'),
});
export type AnnulBody = z.infer<typeof annulBodySchema>;
