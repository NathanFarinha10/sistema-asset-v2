import { z } from 'zod';

import { FUND_DOCUMENT_TYPES } from '../utils/fundDocuments';
import { FEE_BASES } from '../utils/fundFees';

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');
const optionalDay = z
  .union([isoDay, z.literal('')])
  .nullish()
  .transform((v) => v || null);
const optionalId = z
  .union([z.uuid(), z.literal('')])
  .nullish()
  .transform((v) => v || null);
const optionalNumber = z
  .number()
  .nullish()
  .transform((v) => v ?? null);

export const feeIdParamsSchema = z.object({ id: z.uuid('Informe um id válido') });
export const documentIdParamsSchema = z.object({ id: z.uuid('Informe um id válido') });

export const createFeeTypeBodySchema = z.object({
  nome: z.string().trim().min(2, 'Dê um nome ao tipo de taxa').max(60),
});

export const updateFeeTypeBodySchema = z.object({
  nome: z.string().trim().min(2).max(60).optional(),
  ativo: z.boolean().optional(),
});

export const createFeeBodySchema = z.object({
  tipo_id: z.uuid('Escolha o tipo de taxa'),
  /** A subclasse a que a taxa se aplica; sem subclasse, é do fundo todo. */
  classe_id: optionalId,
  taxa: optionalNumber,
  base: z.enum(FEE_BASES, { message: 'Diga se incide sobre a cota patrimonial ou a mercado' }),
  minimo_mensal: optionalNumber,
  /** Os degraus dos primeiros meses: até o mês N vale esta taxa e/ou este mínimo; depois, a normal. */
  condicoes_iniciais: z
    .array(
      z.object({
        ate_mes: z.number().int('O mês final é um número inteiro'),
        taxa: optionalNumber,
        minimo_mensal: optionalNumber,
      }),
    )
    .default([]),
  observacoes: z
    .string()
    .trim()
    .max(1000)
    .nullish()
    .transform((v) => v || null),
  desde: optionalDay,
});
export type CreateFeeBody = z.output<typeof createFeeBodySchema>;

export const endFeeBodySchema = z.object({ ate: optionalDay });
export type EndFeeBody = z.output<typeof endFeeBodySchema>;

export const extraProviderBodySchema = z.object({
  cargo: z.string().trim().min(2, 'Digite o que o prestador faz no fundo').max(80),
  cnpj: z
    .string()
    .transform((v) => v.replace(/\D/g, ''))
    .refine((v) => v.length === 14, 'O CNPJ tem 14 dígitos'),
  nome: z.string().trim().min(2, 'Informe o nome do prestador').max(200),
  desde: optionalDay,
});
export type ExtraProviderBody = z.output<typeof extraProviderBodySchema>;

/** `vigentes` (o padrão) é o que o Cadastro mostra; `todos` traz também o que deixou de valer. */
export const fundDocumentsQuerySchema = z.object({
  exibir: z.enum(['vigentes', 'todos']).default('vigentes'),
});
export type FundDocumentsQuery = z.output<typeof fundDocumentsQuerySchema>;

export const fundDocumentBodySchema = z.object({
  tipo: z.enum(FUND_DOCUMENT_TYPES, { message: 'Tipo de documento inválido' }),
  titulo: z.string().trim().min(1, 'Dê um título').max(200),
  data_ref: isoDay,
  validade: optionalDay,
});
export type FundDocumentBody = z.output<typeof fundDocumentBodySchema>;

export const withdrawDocumentBodySchema = z.object({
  motivo: z.string().trim().min(5, 'Diga por que o documento sai').max(1000),
});
