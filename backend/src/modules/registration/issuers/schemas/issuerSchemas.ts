import { z } from 'zod';

import { cnpjDigits } from '@shared/domain/cnpj';

import { ISSUER_ISSUES } from '../utils/issuerCatalog';

const isoDay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD')
  .optional();

const asOfQuery = { data: isoDay, conhecido: isoDay };

export const listIssuersQuerySchema = z.object({
  ...asOfQuery,
  busca: z.string().trim().max(120, 'A busca tem no máximo 120 caracteres').optional(),
  pendencia: z
    .enum(['com_pendencia', ...ISSUER_ISSUES], { message: 'Pendência inválida' })
    .optional(),
});
export type ListIssuersQuery = z.output<typeof listIssuersQuerySchema>;

export const issuerIdParamsSchema = z.object({ id: z.uuid('Informe um id de emissor válido') });

export const issuerDetailQuerySchema = z.object(asOfQuery);
export type IssuerDetailQuery = z.output<typeof issuerDetailQuerySchema>;

/* ------------------------------------ escrita ------------------------------------ */

const requiredDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');
/** Texto que pode ser limpo: `null` ou vazio limpa; ausente não muda. */
const clearableText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => (v === '' ? null : v));

const issuerFields = {
  nome: clearableText(200),
  grupo_id: z.uuid('Grupo inválido').nullable().optional(),
  setor_id: z.uuid('Setor inválido').nullable().optional(),
  rating_publico: clearableText(20),
  rating_agencia: clearableText(60),
  rating_data: requiredDay.nullable().optional(),
};

export const createIssuerBodySchema = z.object({
  cnpj: z
    .string()
    .transform(cnpjDigits)
    .refine((v) => v.length === 14, 'O CNPJ tem 14 dígitos'),
  ...issuerFields,
});
export type CreateIssuerBody = z.output<typeof createIssuerBodySchema>;

/** Merge parcial: ausente não muda; `null` limpa. */
export const updateIssuerBodySchema = z.object({
  ...issuerFields,
  vigente_desde: requiredDay.nullable().optional(),
});
export type UpdateIssuerBody = z.output<typeof updateIssuerBodySchema>;

export const groupIdParamsSchema = z.object({ id: z.uuid('Informe um id de grupo válido') });

export const groupBodySchema = z.object({
  nome: z.string().trim().min(2, 'Dê um nome ao grupo').max(200),
  observacoes: z
    .string()
    .trim()
    .max(2000)
    .nullish()
    .transform((v) => (v ? v : null)),
});
export type GroupBody = z.output<typeof groupBodySchema>;

export const updateGroupBodySchema = z.object({
  nome: z.string().trim().min(2, 'Dê um nome ao grupo').max(200).optional(),
  observacoes: clearableText(2000),
});
export type UpdateGroupBody = z.output<typeof updateGroupBodySchema>;
