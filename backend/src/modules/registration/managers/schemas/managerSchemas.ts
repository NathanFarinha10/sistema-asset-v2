import { z } from 'zod';

import {
  CVM_CATEGORIES,
  MANAGER_DOCUMENT_TYPES,
  MANAGER_ISSUES,
  MANAGER_STATUSES,
  OFFICER_ROLES,
} from '../utils/managerRules';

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

export const managerIdParamsSchema = z.object({ id: z.uuid('Informe um id válido') });

/** A ficha da gestora: o Cadastro pede só os documentos `vigentes`; `todos` traz o resto. */
export const managerDetailQuerySchema = z.object({
  exibir: z.enum(['vigentes', 'todos']).default('vigentes'),
});
export type ManagerDetailQuery = z.output<typeof managerDetailQuerySchema>;

export const listManagersQuerySchema = z.object({
  busca: z.string().trim().max(120, 'A busca tem no máximo 120 caracteres').optional(),
  situacao: z.enum(MANAGER_STATUSES, { message: 'Situação inválida' }).optional(),
  pendencia: z
    .enum(['com_pendencia', ...MANAGER_ISSUES], { message: 'Pendência inválida' })
    .optional(),
});
export type ListManagersQuery = z.output<typeof listManagersQuerySchema>;

/**
 * Merge parcial: ausente não muda; `null` (ou vazio) limpa. O nome de uso e o CNPJ não entram: são
 * da unidade da organização.
 */
export const updateManagerBodySchema = z.object({
  razao_social: clearableText(200),
  codigo_cvm: clearableText(10),
  codigo_anbima: clearableText(20),
  categoria_cvm: z
    .union([
      z.enum(CVM_CATEGORIES, { message: 'Categoria inválida' }),
      z.literal('').transform(() => null),
    ])
    .nullable()
    .optional(),
  ato_autorizacao: clearableText(120),
  data_autorizacao: clearableDay,
  inicio_atividades: clearableDay,
  situacao: z.enum(MANAGER_STATUSES, { message: 'Situação inválida' }).optional(),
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
export type UpdateManagerBody = z.output<typeof updateManagerBodySchema>;

export const officerBodySchema = z.object({
  cargo: z.enum(OFFICER_ROLES, { message: 'Cargo inválido' }),
  /** O nome do cargo, quando `cargo` é `outro` (a regra confere o texto). */
  outro_cargo: z
    .string()
    .trim()
    .nullish()
    .transform((v) => v || null),
  nome: z.string().trim().min(2, 'Informe o nome').max(200),
  email: z
    .union([z.email('E-mail inválido').max(200), z.literal('')])
    .nullish()
    .transform((v) => v || null),
  telefone: z
    .string()
    .trim()
    .max(40)
    .nullish()
    .transform((v) => v || null),
  desde: optionalDay,
});
export type OfficerBody = z.output<typeof officerBodySchema>;

export const endOfficerBodySchema = z.object({ ate: optionalDay });
export type EndOfficerBody = z.output<typeof endOfficerBodySchema>;

export const documentBodySchema = z.object({
  tipo: z.enum(MANAGER_DOCUMENT_TYPES, { message: 'Tipo de documento inválido' }),
  titulo: z.string().trim().min(1, 'Dê um título').max(200),
  data_ref: isoDay,
  validade: optionalDay,
});
export type DocumentBody = z.output<typeof documentBodySchema>;

export const withdrawBodySchema = z.object({
  motivo: z.string().trim().min(5, 'Diga por que o documento sai').max(1000),
});
