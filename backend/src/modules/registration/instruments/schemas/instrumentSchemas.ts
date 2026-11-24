import { z } from 'zod';

import { DATA_SOURCES, IDENTIFIER_KINDS } from '@shared/domain/identity';

import { DESKS, INSTRUMENT_CATEGORIES, INSTRUMENT_DOCUMENT_TYPES } from '../types/instrument.types';
import { QUALITY_ISSUES } from '../utils/catalog';

const isoDay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD')
  .optional();

/** O contexto bitemporal da URL: `?data=` (vigente em) e `?conhecido=` (como sabíamos em). */
const asOfQuery = {
  data: isoDay,
  conhecido: isoDay,
};

export const listInstrumentsQuerySchema = z.object({
  ...asOfQuery,
  busca: z.string().trim().max(120, 'A busca tem no máximo 120 caracteres').optional(),
  categoria: z.enum(INSTRUMENT_CATEGORIES, { message: 'Categoria inválida' }).optional(),
  mesa: z.enum(DESKS, { message: 'Mesa inválida' }).optional(),
  emissor: z
    .string()
    .regex(/^\d{14}$/, 'Informe o CNPJ do emissor com 14 dígitos, sem pontuação')
    .optional(),
  pendencia: z
    .enum(['com_pendencia', ...QUALITY_ISSUES], { message: 'Pendência inválida' })
    .optional(),
  pagina: z.coerce
    .number({ message: 'A página deve ser um número inteiro' })
    .int('A página deve ser um número inteiro')
    .min(1, 'A página deve ser maior ou igual a 1')
    .default(1),
  por_pagina: z.coerce
    .number({ message: 'A quantidade por página deve ser um número inteiro' })
    .int('A quantidade por página deve ser um número inteiro')
    .min(1, 'A quantidade por página deve ser maior ou igual a 1')
    .max(500, 'A quantidade por página deve ser no máximo 500')
    .default(100),
});
export type ListInstrumentsQuery = z.output<typeof listInstrumentsQuerySchema>;

export const instrumentIdParamsSchema = z.object({
  id: z.uuid('Informe um id de instrumento válido'),
});

/** O rascunho do "Novo instrumento" a partir da linha sem par de uma carteira. */
export const lineDraftQuerySchema = z.object({
  carteira: z.uuid('Informe um id de carteira válido'),
  linha: z.coerce
    .number({ message: 'A linha deve ser um número inteiro' })
    .int('A linha deve ser um número inteiro')
    .min(1, 'A linha deve ser maior ou igual a 1'),
});
export type LineDraftQuery = z.output<typeof lineDraftQuerySchema>;

export const instrumentDetailQuerySchema = z.object(asOfQuery);
export type InstrumentDetailQuery = z.output<typeof instrumentDetailQuerySchema>;

export const listUnionProposalsQuerySchema = z.object({
  ...asOfQuery,
  situacao: z
    .enum(['pendente', 'aprovada', 'rejeitada'], { message: 'Situação inválida' })
    .default('pendente'),
});
export type ListUnionProposalsQuery = z.output<typeof listUnionProposalsQuerySchema>;

/* ------------------------------------ escrita ------------------------------------ */

const requiredDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');
const cnpj = z.string().regex(/^\d{14}$/, 'Informe o CNPJ com 14 dígitos, sem pontuação');
const reason = z.string().trim().min(5, 'Diga o motivo (ao menos 5 letras)').max(1000);

const identifierSchema = z.object({
  tipo: z.enum(IDENTIFIER_KINDS, { message: 'Tipo de identificador inválido' }),
  valor: z.string().trim().min(1, 'Informe o identificador').max(200),
  fonte: z.enum(DATA_SOURCES, { message: 'Fonte inválida' }).optional(),
});
export const identifierBodySchema = identifierSchema;
export type IdentifierBody = z.output<typeof identifierSchema>;

export const createInstrumentBodySchema = z.object({
  nome: z.string().trim().min(2, 'Dê um nome ao instrumento').max(200),
  categoria: z.enum(INSTRUMENT_CATEGORIES, { message: 'Categoria inválida' }),
  mesa: z.enum(DESKS, { message: 'Mesa inválida' }).optional(),
  emissor_cnpj: cnpj.nullish().transform((v) => v ?? null),
  observacoes: z
    .string()
    .trim()
    .max(2000)
    .nullish()
    .transform((v) => (v ? v : null)),
  vigente_desde: requiredDay.nullish().transform((v) => v ?? null),
  identificadores: z.array(identifierSchema).max(20).default([]),
  /** O ativo em análise de Oportunidades › Novos Ativos de onde o instrumento veio. */
  ativo_id: z.uuid('Informe um id de ativo válido').optional(),
});
export type CreateInstrumentBody = z.output<typeof createInstrumentBodySchema>;

export const prospectDraftQuerySchema = z.object({
  ativo: z.uuid('Informe um id de ativo válido'),
});

/** Merge parcial: ausente não muda; `null` limpa (emissor e observações). */
export const updateInstrumentBodySchema = z.object({
  nome: z.string().trim().min(2, 'Dê um nome ao instrumento').max(200).optional(),
  categoria: z.enum(INSTRUMENT_CATEGORIES, { message: 'Categoria inválida' }).optional(),
  mesa: z.enum(DESKS, { message: 'Mesa inválida' }).optional(),
  emissor_cnpj: cnpj.nullable().optional(),
  observacoes: z
    .string()
    .trim()
    .max(2000)
    .nullable()
    .optional()
    .transform((v) => (v === '' ? null : v)),
  vigente_desde: requiredDay.nullish().transform((v) => v ?? null),
});
export type UpdateInstrumentBody = z.output<typeof updateInstrumentBodySchema>;

export const identifierParamsSchema = z.object({
  id: z.uuid('Informe um id de instrumento válido'),
  identifierId: z.uuid('Informe um id de identificador válido'),
});

export const mergeBodySchema = z.object({
  destino_id: z.uuid('Escolha o cadastro que fica'),
  motivo: reason,
});
export type MergeBody = z.output<typeof mergeBodySchema>;

export const proposalDecisionBodySchema = z.object({
  decisao: z.enum(['unir', 'rejeitar'], { message: 'Decisão inválida' }),
  destino_id: z
    .uuid()
    .nullish()
    .transform((v) => v ?? null),
  motivo: reason,
});
export type ProposalDecisionBody = z.output<typeof proposalDecisionBodySchema>;

export const idParamsSchema = z.object({ id: z.uuid('Identificador inválido') });
export const reasonBodySchema = z.object({ motivo: reason });

/* --------------------------------- ficha por tipo e documentos --------------------------------- */

/**
 * Mudança na ficha por tipo: `campos` leva só o que muda (`null` limpa). Cada campo é conferido
 * contra o catálogo da categoria no service (`utils/profileFields`).
 */
export const updateProfileBodySchema = z.object({
  campos: z
    .record(z.string().regex(/^[a-z_]{2,60}$/), z.unknown())
    .refine((value) => Object.keys(value).length > 0, 'Informe ao menos um campo'),
  vigente_desde: isoDay.nullable(),
});
export type UpdateProfileBody = z.output<typeof updateProfileBodySchema>;

/** O quadro societário: a lista dos sócios diretos substitui a que valia (regras em `ownership.ts`). */
export const updateOwnershipBodySchema = z.object({
  socios: z
    .array(
      z.object({
        instrumento_id: z.uuid('Informe um id de instrumento válido').nullable(),
        nome: z.string().trim().max(200, 'O nome tem no máximo 200 caracteres').nullable(),
        percentual: z
          .number({ message: 'O percentual deve ser um número' })
          .gt(0, 'O percentual deve ser maior que zero')
          .max(100, 'O percentual não passa de 100')
          .nullable(),
      }),
    )
    .max(60, 'No máximo 60 sócios'),
  vigente_desde: isoDay.nullable(),
  motivo: z.string().trim().max(500, 'O motivo tem no máximo 500 caracteres').nullable(),
});
export type UpdateOwnershipBody = z.output<typeof updateOwnershipBodySchema>;

export const instrumentDocumentBodySchema = z.object({
  tipo: z.enum(INSTRUMENT_DOCUMENT_TYPES, { message: 'Tipo de documento inválido' }),
  titulo: z.string().trim().min(1, 'Dê um título').max(200),
  data_ref: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD'),
  validade: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD')
    .optional()
    .or(z.literal('').transform(() => undefined)),
});
export type InstrumentDocumentBody = z.output<typeof instrumentDocumentBodySchema>;

export const documentIdParamsSchema = z.object({
  id: z.uuid('Informe um id de documento válido'),
});

export const withdrawDocumentBodySchema = z.object({
  motivo: z.string().trim().min(5, 'Diga por que o documento sai').max(1000),
});
