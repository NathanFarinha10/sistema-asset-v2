import { z } from 'zod';

import { DESKS, INSTRUMENT_CATEGORIES } from '../types/instrument.types';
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

export const instrumentDetailQuerySchema = z.object(asOfQuery);
export type InstrumentDetailQuery = z.output<typeof instrumentDetailQuerySchema>;

export const listUnionProposalsQuerySchema = z.object({
  ...asOfQuery,
  situacao: z
    .enum(['pendente', 'aprovada', 'rejeitada'], { message: 'Situação inválida' })
    .default('pendente'),
});
export type ListUnionProposalsQuery = z.output<typeof listUnionProposalsQuerySchema>;
