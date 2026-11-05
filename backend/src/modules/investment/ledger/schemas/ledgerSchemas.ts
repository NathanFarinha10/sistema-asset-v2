import { z } from 'zod';

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');
const positive = (label: string) =>
  z.number({ message: `${label} é um número` }).positive(`${label} tem de ser positivo`);

export const classIdParamsSchema = z.object({ classId: z.uuid('Informe um id de classe válido') });
export const entryIdParamsSchema = z.object({ id: z.uuid('Informe um id de lançamento válido') });

export const bookQuerySchema = z.object({
  data: isoDay.optional(),
  conhecido: isoDay.optional(),
});
export type BookQuery = z.output<typeof bookQuerySchema>;

export const DOCUMENT_KINDS = [
  'nota_de_corretagem',
  'boletim_de_subscricao',
  'extrato',
  'ordem',
  'outro',
] as const;

export const boletaBodySchema = z
  .object({
    tipo: z.enum(['compra', 'venda', 'aplicacao', 'resgate'], {
      message: 'Tipo de boleta inválido',
    }),
    data_operacao: isoDay,
    data_liquidacao: isoDay,
    instrumento_id: z.uuid('Informe um id de instrumento válido').nullable().optional(),
    quantidade: positive('A quantidade'),
    preco: positive('O preço'),
    custos: z.number().min(0, 'Os custos não podem ser negativos').default(0),
    documento: z.object({
      tipo: z.enum(DOCUMENT_KINDS, { message: 'Tipo de documento inválido' }),
      numero: z.string().trim().max(120).nullable().optional(),
      observacao: z.string().trim().max(1000).nullable().optional(),
    }),
  })
  .refine((b) => !['compra', 'venda'].includes(b.tipo) || !!b.instrumento_id, {
    message: 'Compra e venda pedem o ativo',
    path: ['instrumento_id'],
  });
export type BoletaBody = z.output<typeof boletaBodySchema>;

/** Calcular a cota gerencial de um dia (padrão: hoje), como sabíamos em `conhecido`. */
export const valuationBodySchema = z.object({
  data: isoDay.optional(),
  conhecido: isoDay.optional(),
});
export type ValuationBody = z.output<typeof valuationBodySchema>;

export const valuationQuerySchema = z.object({ data: isoDay.optional() });
export type ValuationQuery = z.output<typeof valuationQuerySchema>;

export const valuationSeriesQuerySchema = z.object({
  limite: z.coerce.number().int().min(1).max(500).default(60),
});
export type ValuationSeriesQuery = z.output<typeof valuationSeriesQuerySchema>;

export const reverseBodySchema = z.object({
  motivo: z.string().trim().min(5, 'Diga o motivo do estorno (ao menos 5 letras)').max(1000),
});
export type ReverseBody = z.output<typeof reverseBodySchema>;
