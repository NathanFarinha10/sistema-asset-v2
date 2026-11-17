import { z } from 'zod';

import { esgReviewsSchema, VOTES, VOTING_ROLES, DECISIONS } from '../utils/committee';
import { OPERATION_STATUSES, RESULTS, SEGMENTS, SIDES } from '../types/trading.types';

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');
const text = (label: string, max: number) =>
  z
    .string()
    .trim()
    .min(1, `${label} é obrigatório`)
    .max(max, `${label}: no máximo ${max} caracteres`);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `No máximo ${max} caracteres`)
    .nullish()
    .transform((v) => v || null);
const positive = (label: string) =>
  z.number({ message: `${label} é um número` }).positive(`${label} tem de ser positivo`);
const optionalPositive = (label: string) =>
  positive(label)
    .nullish()
    .transform((v) => v ?? null);

export const idParamsSchema = z.object({ id: z.uuid('Informe um id válido') });

export const listOperationsQuerySchema = z.object({
  situacao: z.enum(OPERATION_STATUSES, { message: 'Situação inválida' }).optional(),
  fundo_id: z.uuid('Informe um id de fundo válido').optional(),
});
export type ListOperationsQuery = z.output<typeof listOperationsQuerySchema>;

export const previewQuerySchema = z.object({
  classe_id: z.uuid('Informe um id de classe válido'),
  valor: z.coerce.number().positive('O valor tem de ser positivo').optional(),
});
export type PreviewQuery = z.output<typeof previewQuerySchema>;

export const newOperationBodySchema = z.object({
  classe_id: z.uuid('Informe um id de classe válido'),
  lado: z.enum(SIDES, { message: 'O lado é compra ou venda' }),
  segmento: z.enum(SEGMENTS, { message: 'Segmento inválido' }),
  credito_privado: z.boolean({ message: 'Diga se é crédito privado' }),
  instrumento_id: z
    .uuid('Informe um id de ativo válido')
    .nullish()
    .transform((v) => v ?? null),
  ativo: text('O ativo', 200),
  emissor: optionalText(200),
  indexador: optionalText(40),
  valor: positive('O valor'),
  quantidade: optionalPositive('A quantidade'),
  preco: optionalPositive('O preço'),
  taxa: z
    .number({ message: 'A taxa é um número' })
    .min(0, 'A taxa não pode ser negativa')
    .nullish()
    .transform((v) => v ?? null),
  vencimento: isoDay.nullish().transform((v) => v ?? null),
  tese: text('A tese', 4000),
  /** O ativo recomendado em Oportunidades › Novos Ativos de onde a operação veio. */
  ativo_em_analise_id: z.uuid('Informe um id de ativo válido').optional(),
});
export type NewOperationBody = z.output<typeof newOperationBodySchema>;

export const prospectDraftQuerySchema = z.object({
  ativo: z.uuid('Informe um id de ativo válido'),
});

const result = z.enum(RESULTS, { message: 'Resultado inválido' });

export const analysisBodySchema = z.object({ resultado: result, parecer: text('O parecer', 4000) });
export type AnalysisBody = z.output<typeof analysisBodySchema>;

export const pretradeBodySchema = z.object({ parecer: optionalText(4000) });
export type PretradeBody = z.output<typeof pretradeBodySchema>;

export const approvalBodySchema = z.object({
  resultado: result,
  parecer: text('O parecer', 4000),
  item_ata_id: z
    .uuid('Informe um item de ata válido')
    .nullish()
    .transform((v) => v ?? null),
});
export type ApprovalBody = z.output<typeof approvalBodySchema>;

export const orderBodySchema = z.object({
  resultado: result,
  parecer: optionalText(2000),
  data: isoDay,
  quantidade: optionalPositive('A quantidade'),
  preco: optionalPositive('O preço'),
  contraparte: optionalText(200),
});
export type OrderBody = z.output<typeof orderBodySchema>;

export const checkBodySchema = z.object({
  resultado: result,
  parecer: optionalText(2000),
  lancamentos: z.array(z.uuid('Informe um lançamento válido')).max(50).default([]),
});
export type CheckBody = z.output<typeof checkBodySchema>;

export const cancelBodySchema = z.object({
  motivo: z.string().trim().min(5, 'Diga o motivo do cancelamento (ao menos 5 letras)').max(1000),
});
export type CancelBody = z.output<typeof cancelBodySchema>;

export const limitBodySchema = z.object({
  fundo_id: z.uuid('Informe um id de fundo válido'),
  limite_pct: z
    .number({ message: 'O limite é um número' })
    .min(0, 'O limite não pode ser negativo')
    .max(100, 'O limite é um percentual do PL (até 100)'),
  inicio: isoDay,
  motivo: z.string().trim().min(5, 'Diga o motivo (ao menos 5 letras)').max(1000),
});
export type LimitBody = z.output<typeof limitBodySchema>;

/* ------------------------------------ comitê ------------------------------------ */

export const listMinutesQuerySchema = z.object({
  fundo_id: z.uuid('Informe um id de fundo válido').optional(),
  situacao: z
    .enum(['rascunho', 'fechada', 'substituida'], { message: 'Situação inválida' })
    .optional(),
});
export type ListMinutesQuery = z.output<typeof listMinutesQuerySchema>;

export const newMinuteBodySchema = z.object({
  fundo_id: z.uuid('Informe um id de fundo válido'),
  data_reuniao: isoDay,
  titulo: text('O título', 300),
  pauta: optionalText(4000),
});
export type NewMinuteBody = z.output<typeof newMinuteBodySchema>;

export const minutePatchBodySchema = z.object({
  titulo: text('O título', 300).optional(),
  data_reuniao: isoDay.optional(),
  pauta: optionalText(4000).optional(),
  condicoes: optionalText(4000).optional(),
  notas: optionalText(4000).optional(),
  esg: esgReviewsSchema.optional(),
  itens: z
    .array(
      z.object({
        lado: z.enum(SIDES, { message: 'O lado é compra ou venda' }),
        instrumento_id: z
          .uuid('Informe um id de ativo válido')
          .nullish()
          .transform((v) => v ?? null),
        ativo: text('O ativo', 200),
        valor_maximo: positive('O valor máximo'),
        observacao: optionalText(1000),
      }),
    )
    .max(50)
    .optional(),
  votos: z
    .array(
      z.object({
        usuario_id: z.uuid('Informe um participante válido'),
        papel: z.enum(VOTING_ROLES, { message: 'Papel de voto inválido' }),
        voto: z.enum(VOTES, { message: 'Voto inválido' }),
        observacao: optionalText(1000),
      }),
    )
    .max(30)
    .optional(),
});
export type MinutePatchBody = z.output<typeof minutePatchBodySchema>;

export const closeMinuteBodySchema = z.object({
  decisao: z.enum(DECISIONS, { message: 'Decisão inválida' }),
});
export type CloseMinuteBody = z.output<typeof closeMinuteBodySchema>;
