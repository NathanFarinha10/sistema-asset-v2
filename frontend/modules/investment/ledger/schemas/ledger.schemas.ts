import { z } from 'zod';

/** Respostas de `/investment/ledger`, validadas na borda. */

export const booksResponseSchema = z.object({
  livros: z.array(
    z.object({
      classe_id: z.string(),
      fundo_id: z.string(),
      fundo_cnpj: z.string(),
      fundo_nome: z.string(),
      classe_nome: z.string().nullable(),
      corte: z.string(),
      lancamentos: z.number(),
    })
  ),
});
export type OpenBook = z.infer<typeof booksResponseSchema>['livros'][number];

const legSchema = z.object({
  conta: z.string(),
  instrumento_id: z.string().nullable(),
  instrumento_nome: z.string().nullable(),
  quantidade: z.number().nullable(),
  valor: z.number(),
  nota: z.string().nullable(),
});

export const statementResponseSchema = z.object({
  lancamentos: z.array(
    z.object({
      id: z.string(),
      tipo: z.string(),
      data_operacao: z.string(),
      data_liquidacao: z.string().nullable(),
      descricao: z.string(),
      origem: z.string(),
      reconstrucao: z.boolean(),
      boleta: z.string().nullable(),
      documento: z.record(z.string(), z.unknown()).nullable(),
      estorna: z.string().nullable(),
      estornado_por: z.object({ id: z.string(), em: z.string() }).nullable(),
      estorno_pendente: z.string().nullable(),
      registrado_em: z.string(),
      pernas: z.array(legSchema),
    })
  ),
});
export type StatementEntry = z.infer<typeof statementResponseSchema>['lancamentos'][number];

export const bookResponseSchema = z.object({
  livro: z.object({
    data: z.string(),
    conhecido_em: z.string(),
    corte: z.string(),
    antes_do_corte: z.boolean(),
    caixa: z.number(),
    a_receber: z.number(),
    a_pagar: z.number(),
    cotas: z.number(),
    lancamentos: z.number(),
    ativos: z.array(
      z.object({
        instrumento_id: z.string(),
        instrumento_nome: z.string(),
        quantidade: z.number(),
        custo: z.number(),
      })
    ),
  }),
});
export type BookView = z.infer<typeof bookResponseSchema>['livro'];

/** A cota gerencial de um dia: o resultado gravado do cálculo (ADR 0008). */
export const VALUATION_SEALS = [
  'oficial',
  'quebra',
  'estimado',
  'gerencial',
  'incompleta',
] as const;

const valuationSchema = z.object({
  id: z.string(),
  data: z.string(),
  conhecido_em: z.string(),
  calculado_em: z.string(),
  gatilho: z.string(),
  selo: z.enum(VALUATION_SEALS),
  pl: z.number(),
  cota: z.number().nullable(),
  cotas: z.number(),
  ativos_total: z.number(),
  caixa: z.number(),
  a_receber: z.number(),
  a_pagar: z.number(),
  precos_faltando: z.number(),
  precos_antigos: z.number(),
  oficial: z
    .object({
      fonte: z.string(),
      carteira_id: z.string().nullable(),
      cota: z.number().nullable(),
      pl: z.number().nullable(),
      diferenca_pb: z.number().nullable(),
      diferenca_pl: z.number().nullable(),
    })
    .nullable(),
  metodo: z.object({
    posicao: z.string(),
    preco: z.string(),
    politica: z.object({
      version: z.string(),
      staleAfterDays: z.number(),
      toleranceBps: z.number(),
    }),
  }),
  lancamentos: z.number(),
  desatualizada: z.boolean(),
  mudancas_depois: z.object({ lancamentos: z.number(), carteiras: z.number() }).nullable(),
  ativos: z.array(
    z.object({
      instrumento_id: z.string(),
      instrumento_nome: z.string(),
      quantidade: z.number(),
      custo: z.number(),
      preco: z.number().nullable(),
      fonte: z.string().nullable(),
      data_preco: z.string().nullable(),
      dias: z.number().nullable(),
      antigo: z.boolean(),
      fundo_da_casa: z.boolean(),
      valor: z.number().nullable(),
    })
  ),
});
export const valuationResponseSchema = z.object({ cota_gerencial: valuationSchema.nullable() });
export type ValuationView = z.infer<typeof valuationSchema>;

export const boletaResponseSchema = z.object({
  boleta: z.object({
    id: z.string(),
    lancamentos: z.array(z.string()),
    valor_bruto: z.number(),
    valor_liquido: z.number(),
  }),
});
export type BoletaResult = z.infer<typeof boletaResponseSchema>['boleta'];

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

/** O que o fluxo "Lançar" envia. */
export const boletaFormSchema = z
  .object({
    tipo: z.enum(['compra', 'venda', 'aplicacao', 'resgate']),
    data_operacao: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data da operação'),
    data_liquidacao: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data de liquidação'),
    instrumento_id: z.string().nullable(),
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
  .refine((b) => !['compra', 'venda'].includes(b.tipo) || !!b.instrumento_id, {
    message: 'Escolha o ativo',
    path: ['instrumento_id'],
  })
  .refine((b) => b.data_liquidacao >= b.data_operacao, {
    message: 'A liquidação não pode ser antes da operação',
    path: ['data_liquidacao'],
  });
export type BoletaForm = z.infer<typeof boletaFormSchema>;
