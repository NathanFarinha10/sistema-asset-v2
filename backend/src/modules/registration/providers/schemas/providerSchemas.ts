import { z } from 'zod';

import { isValidCnpj } from '@shared/domain/cnpj';

import {
  CONTRACT_ROLES,
  FIXED_ROLES,
  PROVIDER_DOCUMENT_TYPES,
  PROVIDER_STATUSES,
} from '../utils/providerRules';

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');
const digits = (value: string) => value.replace(/\D/g, '');

/** Texto que pode ser limpo: `null` ou vazio limpa; ausente não muda. */
const clearableText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => (v === '' ? null : v));
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => v || null);
const optionalEmail = z
  .union([z.email('E-mail inválido').max(200), z.literal('')])
  .nullish()
  .transform((v) => v || null);
const optionalDay = z
  .union([isoDay, z.literal('')])
  .nullish()
  .transform((v) => v || null);

export const idParamsSchema = z.object({ id: z.uuid('Informe um id válido') });

/** O CNPJ na rota: só dígitos, com os verificadores conferidos. */
export const cnpjParamsSchema = z.object({
  cnpj: z
    .string()
    .refine(
      (value) => /^\d{14}$/.test(value) && isValidCnpj(value),
      'CNPJ inválido: confira os dígitos',
    ),
});

export const listProvidersQuerySchema = z.object({
  busca: z.string().trim().max(120, 'A busca tem no máximo 120 caracteres').optional(),
  funcao: z.enum([...FIXED_ROLES, 'outras'], { message: 'Função inválida' }).optional(),
  situacao: z.enum(PROVIDER_STATUSES, { message: 'Situação inválida' }).optional(),
});
export type ListProvidersQuery = z.output<typeof listProvidersQuerySchema>;

export const createProviderBodySchema = z.object({
  cnpj: z.string().transform(digits).refine(isValidCnpj, 'CNPJ inválido: confira os dígitos'),
  nome: z.string().trim().min(2, 'Informe o nome').max(200),
});
export type CreateProviderBody = z.output<typeof createProviderBodySchema>;

/** Merge parcial: ausente não muda; `null` (ou vazio) limpa. O CNPJ não entra: é a identidade. */
export const updateProviderBodySchema = z.object({
  nome: clearableText(200),
  razao_social: clearableText(200),
  codigo_cvm: clearableText(10),
  codigo_anbima: clearableText(20),
  situacao: z.enum(PROVIDER_STATUSES, { message: 'Situação inválida' }).optional(),
  site: clearableText(200),
  email: z
    .union([z.email('E-mail inválido').max(200), z.literal('').transform(() => null)])
    .nullable()
    .optional(),
  telefone: clearableText(40),
  endereco: clearableText(200),
  cidade: clearableText(100),
  uf: z
    .string()
    .trim()
    .toUpperCase()
    .max(2)
    .nullable()
    .optional()
    .transform((v) => (v === '' ? null : v)),
  cep: z
    .string()
    .nullable()
    .optional()
    .transform((v) => (v === undefined || v === null ? v : digits(v) || null)),
  observacoes: clearableText(4000),
});
export type UpdateProviderBody = z.output<typeof updateProviderBodySchema>;

export const contactBodySchema = z.object({
  nome: z.string().trim().min(2, 'Informe o nome').max(200),
  cargo: optionalText(100),
  email: optionalEmail,
  telefone: optionalText(40),
  desde: optionalDay,
});
export type ContactBody = z.output<typeof contactBodySchema>;

export const endContactBodySchema = z.object({ ate: optionalDay });
export type EndContactBody = z.output<typeof endContactBodySchema>;

export const contractBodySchema = z.object({
  funcao: z.enum(CONTRACT_ROLES, { message: 'Função inválida' }),
  /** O que o prestador faz, quando `funcao` é `outro` (a regra confere o texto). */
  outra_funcao: optionalText(120),
  fundo_id: z
    .union([z.uuid('Informe um id de fundo válido'), z.literal('')])
    .nullish()
    .transform((v) => v || null),
  referencia: z.string().trim().min(2, 'Informe o número ou o título do contrato').max(200),
  inicio: optionalDay,
  fim: optionalDay,
  aviso_previo_dias: z
    .number()
    .int('Use dias inteiros')
    .nullish()
    .transform((v) => v ?? null),
  nivel_de_servico: optionalText(2000),
  observacoes: optionalText(4000),
});
export type ContractBody = z.output<typeof contractBodySchema>;

export const terminateContractBodySchema = z.object({
  em: optionalDay,
  motivo: z.string().trim().min(5, 'Diga por que o contrato termina').max(1000),
});
export type TerminateContractBody = z.output<typeof terminateContractBodySchema>;

export const documentBodySchema = z.object({
  tipo: z.enum(PROVIDER_DOCUMENT_TYPES, { message: 'Tipo de documento inválido' }),
  titulo: z.string().trim().min(1, 'Dê um título').max(200),
  data_ref: isoDay,
  validade: optionalDay,
});
export type DocumentBody = z.output<typeof documentBodySchema>;

export const withdrawBodySchema = z.object({
  motivo: z.string().trim().min(5, 'Diga por que o documento sai').max(1000),
});
