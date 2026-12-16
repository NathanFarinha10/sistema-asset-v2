import { z } from 'zod';

import {
  INVESTOR_PROFILES,
  KYC_STATUSES,
  PERSON_DOCUMENT_TYPES,
  PERSON_ISSUES,
  PERSON_KINDS,
  PERSON_ROLES,
  RISK_LEVELS,
  SUITABILITY_LEVELS,
} from '../utils/personRules';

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
const clearableDay = z
  .union([isoDay, z.literal('').transform(() => null)])
  .nullable()
  .optional();
const optionalDay = z
  .union([isoDay, z.literal('')])
  .nullish()
  .transform((v) => v || null);

export const personIdParamsSchema = z.object({ id: z.uuid('Informe um id válido') });

export const listPeopleQuerySchema = z.object({
  busca: z.string().trim().max(120, 'A busca tem no máximo 120 caracteres').optional(),
  papel: z.enum(PERSON_ROLES, { message: 'Papel inválido' }).optional(),
  tipo: z.enum(PERSON_KINDS, { message: 'Tipo inválido' }).optional(),
  pendencia: z
    .enum(['com_pendencia', ...PERSON_ISSUES], { message: 'Pendência inválida' })
    .optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  por_pagina: z.coerce.number().int().min(1).max(200).default(50),
});
export type ListPeopleQuery = z.output<typeof listPeopleQuerySchema>;

const personFields = {
  nome_fantasia: clearableText(200),
  email: z
    .union([z.email('E-mail inválido').max(200), z.literal('').transform(() => null)])
    .nullable()
    .optional(),
  telefone: clearableText(40),
  observacoes: clearableText(4000),
  kyc_situacao: z.enum(KYC_STATUSES, { message: 'Situação de KYC inválida' }).optional(),
  kyc_data: clearableDay,
  kyc_validade: clearableDay,
  risco: z
    .union([
      z.enum(RISK_LEVELS, { message: 'Risco inválido' }),
      z.literal('').transform(() => null),
    ])
    .nullable()
    .optional(),
  pep: z.boolean().nullable().optional(),
};

const documentNumber = z
  .string()
  .transform(digits)
  .refine((v) => v.length === 11 || v.length === 14, 'O CPF tem 11 dígitos e o CNPJ, 14');

export const createPersonBodySchema = z.object({
  tipo: z.enum(PERSON_KINDS, { message: 'Diga se é pessoa física ou jurídica' }),
  documento: z
    .union([z.literal('').transform(() => null), documentNumber])
    .nullable()
    .optional(),
  nome: z.string().trim().min(2, 'Informe o nome').max(200),
  ...personFields,
});
export type CreatePersonBody = z.output<typeof createPersonBodySchema>;

/** Merge parcial: ausente não muda; `null` limpa. O documento só entra quando faltava. */
export const updatePersonBodySchema = z.object({
  nome: z.string().trim().min(2, 'Informe o nome').max(200).optional(),
  documento: documentNumber.optional(),
  ...personFields,
});
export type UpdatePersonBody = z.output<typeof updatePersonBodySchema>;

const optionalId = z
  .union([z.uuid(), z.literal('')])
  .nullish()
  .transform((v) => v || null);

export const roleBodySchema = z.object({
  papel: z.enum(PERSON_ROLES, { message: 'Papel inválido' }),
  detalhe: z
    .string()
    .trim()
    .max(120)
    .nullish()
    .transform((v) => v || null),
  fundo_id: optionalId,
  de_quem_id: optionalId,
  desde: optionalDay,
  // Só no papel de cotista (pacote cotistas): pessoa × subclasse, com o distribuidor e o perfil.
  classe_id: optionalId,
  distribuidor_id: optionalId,
  conta: z
    .string()
    .trim()
    .max(40, 'A conta tem no máximo 40 caracteres')
    .nullish()
    .transform((v) => v || null),
  perfil_investidor: z
    .enum(INVESTOR_PROFILES, { message: 'Perfil de investidor inválido' })
    .nullish()
    .transform((v) => v ?? null),
  suitability: z
    .enum(SUITABILITY_LEVELS, { message: 'Suitability inválido' })
    .nullish()
    .transform((v) => v ?? null),
  suitability_data: optionalDay,
});
export type RoleBody = z.output<typeof roleBodySchema>;

export const endRoleBodySchema = z.object({ ate: optionalDay });
export type EndRoleBody = z.output<typeof endRoleBodySchema>;

export const documentBodySchema = z.object({
  tipo: z.enum(PERSON_DOCUMENT_TYPES, { message: 'Tipo de documento inválido' }),
  titulo: z.string().trim().min(1, 'Dê um título').max(200),
  data_ref: isoDay,
  validade: optionalDay,
});
export type DocumentBody = z.output<typeof documentBodySchema>;

export const withdrawBodySchema = z.object({
  motivo: z.string().trim().min(5, 'Diga por que o documento sai').max(1000),
});
