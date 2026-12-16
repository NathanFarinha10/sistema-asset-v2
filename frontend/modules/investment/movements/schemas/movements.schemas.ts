import { z } from 'zod';

/** Respostas de `/investment/movements` (adendo de 14/12/2026 ao ADR 0003). */
const movementSchema = z.object({
  id: z.string(),
  fundo_id: z.string(),
  fundo_nome: z.string(),
  classe_id: z.string(),
  classe_nome: z.string().nullable(),
  instrumento_id: z.string().nullable(),
  instrumento_nome: z.string().nullable(),
  ativo: z.string(),
  sentido: z.enum(['compra', 'venda']),
  sentido_nome: z.string(),
  data: z.string(),
  quantidade: z.number(),
  preco: z.number().nullable(),
  valor: z.number().nullable(),
  origem: z.string(),
  origem_nome: z.string(),
  boleta: z
    .object({
      id: z.string(),
      descricao: z.string(),
      origem: z.string(),
      situacao: z.string(),
    })
    .nullable(),
  carteira_id: z.string().nullable(),
  nota: z.string().nullable(),
  registrada_em: z.string(),
  anulada_em: z.string().nullable(),
  motivo_anulacao: z.string().nullable(),
});
export const movementsResponseSchema = z.object({
  limitado: z.boolean(),
  movimentacoes: z.array(movementSchema),
});
export type FundMovement = z.infer<typeof movementSchema>;

/** As correções de uma boleta registrada: o antes e o depois dos campos que mudaram. */
export const boletaRevisionsSchema = z.object({
  revisoes: z.array(
    z.object({
      id: z.string(),
      motivo: z.string(),
      corrigida_por: z.string().nullable(),
      corrigida_em: z.string(),
      antes: z.record(z.string(), z.unknown()),
      depois: z.record(z.string(), z.unknown()),
    })
  ),
});
export type BoletaRevision = z.infer<typeof boletaRevisionsSchema>['revisoes'][number];

/** As subclasses em que se pode registrar boleta (`/investment/trading/subclasses`). */
export const classOptionsSchema = z.object({
  classes: z.array(
    z.object({
      classe_id: z.string(),
      classe_nome: z.string().nullable(),
      fundo_id: z.string(),
      fundo_nome: z.string(),
    })
  ),
});
export type ClassOption = z.infer<typeof classOptionsSchema>['classes'][number];

/** O mínimo de `/registration/instruments` que a boleta usa para escolher o ativo. */
export const instrumentSearchSchema = z.object({
  instrumentos: z.array(
    z.object({
      id: z.string(),
      nome: z.string(),
      categoria: z.string(),
      identificadores: z.array(z.object({ tipo: z.string(), valor: z.string() })),
    })
  ),
});
export type InstrumentOption = z.infer<typeof instrumentSearchSchema>['instrumentos'][number];

/** O que o fluxo "Registrar boleta" envia. */
export const boletaFormSchema = z
  .object({
    classe_id: z.string().min(1, 'Escolha o fundo e a subclasse'),
    tipo: z.enum(['compra', 'venda']),
    data_operacao: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data da operação'),
    data_liquidacao: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data de liquidação')
      .nullable(),
    instrumento_id: z.string().min(1, 'Escolha o ativo'),
    quantidade: z
      .number({ message: 'Informe a quantidade' })
      .positive('A quantidade tem de ser positiva'),
    preco: z.number({ message: 'Informe o preço' }).positive('O preço tem de ser positivo'),
    custos: z.number().min(0, 'Os custos não podem ser negativos'),
    documento: z.object({
      tipo: z.enum(['nota_de_corretagem', 'boletim_de_subscricao', 'extrato', 'ordem', 'outro']),
      numero: z.string().nullable(),
      observacao: z.string().nullable(),
    }),
  })
  .refine((b) => !b.data_liquidacao || b.data_liquidacao >= b.data_operacao, {
    message: 'A liquidação não pode ser antes da operação',
    path: ['data_liquidacao'],
  });
export type BoletaForm = z.infer<typeof boletaFormSchema>;
