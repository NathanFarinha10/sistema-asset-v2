import { z } from 'zod';

/** A resposta de `/investment/capital-flows/funds/:id`: o fundo, o que ele aceita e os lançamentos. */

export const flowSchema = z.object({
  id: z.string(),
  classe_id: z.string(),
  classe_nome: z.string().nullable(),
  tipo: z.string(),
  tipo_rotulo: z.string(),
  canal: z.string(),
  oferta: z.string().nullable(),
  /** A data de liquidação: o dia em que o dinheiro entra ou sai. */
  data_liquidacao: z.string(),
  /** Quando o cotista pediu; nula nos lançamentos de antes de ela existir. */
  data_solicitacao: z.string().nullable(),
  /** A liquidação é depois de hoje: o lançamento ainda está a liquidar. */
  futuro: z.boolean(),
  valor: z.number(),
  cotas: z.number().nullable(),
  fonte: z.string(),
  nota: z.string().nullable(),
  lancado_por: z.string().nullable(),
  lancado_em: z.string(),
  anulado_em: z.string().nullable(),
  motivo_da_anulacao: z.string().nullable(),
});
export type CapitalFlow = z.infer<typeof flowSchema>;

export const fundFlowsSchema = z.object({
  fundo: z.object({
    id: z.string(),
    nome: z.string(),
    condominio: z.enum(['aberto', 'fechado']).nullable(),
  }),
  aceita: z.object({
    aporte: z.boolean(),
    resgate: z.boolean(),
    oferta_obrigatoria: z.boolean(),
  }),
  classes: z.array(
    z.object({ id: z.string(), nome: z.string(), encerrada_em: z.string().nullable() })
  ),
  lancamentos: z.array(flowSchema),
});
export type FundFlows = z.infer<typeof fundFlowsSchema>;
