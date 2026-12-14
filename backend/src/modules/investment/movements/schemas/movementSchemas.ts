import { z } from 'zod';

const isoDay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD')
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  }, 'Essa data não existe');
const positive = (label: string) =>
  z.number({ message: `${label} é um número` }).positive(`${label} tem de ser positivo`);

export const idParamsSchema = z.object({ id: z.uuid('Informe um id válido') });

export const DOCUMENT_KINDS = [
  'nota_de_corretagem',
  'boletim_de_subscricao',
  'extrato',
  'ordem',
  'outro',
] as const;

/**
 * Registrar uma boleta: o que o backoffice leu no documento. Compra e venda de um ativo do
 * cadastro; aplicação e resgate de cotas do próprio fundo seguem pelos fluxos de capital.
 */
export const createBoletaBodySchema = z
  .object({
    classe_id: z.uuid('Informe um id de classe válido'),
    tipo: z.enum(['compra', 'venda'], { message: 'Tipo de boleta inválido' }),
    data_operacao: isoDay,
    data_liquidacao: isoDay.nullable().optional(),
    instrumento_id: z.uuid('Informe um id de instrumento válido'),
    quantidade: positive('A quantidade'),
    preco: positive('O preço'),
    custos: z.number().min(0, 'Os custos não podem ser negativos').default(0),
    contraparte: z.string().trim().max(200).nullable().optional(),
    descricao: z.string().trim().max(500).optional(),
    documento: z.object({
      tipo: z.enum(DOCUMENT_KINDS, { message: 'Tipo de documento inválido' }),
      numero: z.string().trim().max(120).nullable().optional(),
      observacao: z.string().trim().max(1000).nullable().optional(),
    }),
  })
  .refine((body) => !body.data_liquidacao || body.data_liquidacao >= body.data_operacao, {
    message: 'A liquidação não pode ser antes da operação',
    path: ['data_liquidacao'],
  });
export type CreateBoletaBody = z.output<typeof createBoletaBodySchema>;

export const reasonBodySchema = z.object({
  motivo: z.string().trim().min(5, 'Diga o motivo (ao menos 5 letras)').max(1000),
});
export type ReasonBody = z.output<typeof reasonBodySchema>;

export const listMovementsQuerySchema = z
  .object({
    fundo_id: z.uuid('Informe um id de fundo válido').optional(),
    classe_id: z.uuid('Informe um id de classe válido').optional(),
    instrumento_id: z.uuid('Informe um id de instrumento válido').optional(),
    de: isoDay.optional(),
    ate: isoDay.optional(),
    sentido: z.enum(['compra', 'venda']).optional(),
    anuladas: z.enum(['true', 'false']).default('false'),
  })
  .refine((query) => !query.de || !query.ate || query.de <= query.ate, {
    message: 'A data inicial não pode ser depois da final',
    path: ['de'],
  });
export type ListMovementsQuery = z.output<typeof listMovementsQuerySchema>;
