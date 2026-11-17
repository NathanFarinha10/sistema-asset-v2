import { z } from 'zod';

import { cnpjDigits } from '@shared/domain/cnpj';

import { CLASS_KINDS } from '../types/fundStructure.types';
import { FUND_ISSUES } from '../utils/fundCatalog';
import { FUND_SOURCE_GROUPS } from '../utils/fundEdit';

const isoDay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD')
  .optional();

const asOfQuery = { data: isoDay, conhecido: isoDay };

export const listFundsQuerySchema = z.object({
  ...asOfQuery,
  busca: z.string().trim().max(120, 'A busca tem no máximo 120 caracteres').optional(),
  gestora: z
    .string()
    .regex(/^\d{14}$/, 'Informe o CNPJ da gestora com 14 dígitos, sem pontuação')
    .optional(),
  pendencia: z
    .enum(['com_pendencia', ...FUND_ISSUES], { message: 'Pendência inválida' })
    .optional(),
});
export type ListFundsQuery = z.output<typeof listFundsQuerySchema>;

export const fundIdParamsSchema = z.object({ id: z.uuid('Informe um id de fundo válido') });

export const fundDetailQuerySchema = z.object(asOfQuery);
export type FundDetailQuery = z.output<typeof fundDetailQuerySchema>;

/* ------------------------------------ escrita ------------------------------------ */

const requiredDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');
const cnpj = z
  .string()
  .transform(cnpjDigits)
  .refine((v) => v.length === 14, 'O CNPJ tem 14 dígitos');
/** Texto que pode ser limpo: `null` ou vazio limpa; ausente não muda. */
const clearableText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => (v === '' ? null : v));
/** Taxa em % ao ano. */
const fee = z
  .number({ message: 'A taxa é um número' })
  .min(0, 'A taxa não pode ser negativa')
  .max(100, 'A taxa é em % ao ano')
  .nullable()
  .optional();
const days = z
  .number({ message: 'O prazo é um número de dias' })
  .int('O prazo é um número inteiro de dias')
  .min(0, 'O prazo não pode ser negativo')
  .max(3650, 'O prazo passa de dez anos')
  .nullable()
  .optional();
const provider = z
  .object({ cnpj: cnpj.nullable(), nome: clearableText(200).transform((v) => v ?? null) })
  .nullable()
  .optional();

const fundFields = {
  tipo_anbima: clearableText(10),
  gestora: provider,
  administrador: provider,
  custodiante: provider,
  auditor: provider,
  escriturador: provider,
  distribuidor: provider,
  listado: z.boolean().nullable().optional(),
  ticker: clearableText(12),
  condominio: z.enum(['aberto', 'fechado']).nullable().optional(),
  taxas: z.object({ gestao: fee, administracao: fee, custodia: fee }).optional(),
  prazos: z
    .object({
      aplicacao_cotizacao: days,
      aplicacao_liquidacao: days,
      resgate_cotizacao: days,
      resgate_liquidacao: days,
      contagem: z.enum(['uteis', 'corridos']).nullable().optional(),
    })
    .optional(),
};

export const createFundBodySchema = z.object({
  cnpj,
  nome: z.string().trim().min(2, 'Dê um nome ao fundo').max(200),
  ...fundFields,
  /** Cria junto a classe única (padrão). Fundo com senioridade: mande `false` e crie as classes. */
  classe_unica: z.boolean().default(true),
  vigente_desde: requiredDay.nullable().optional(),
  /** O fundo em estruturação (Oportunidades) de onde o fundo veio; ele passa a apontar para cá. */
  estruturacao_id: z.uuid('Informe um id de estruturação válido').optional(),
});
export type CreateFundBody = z.output<typeof createFundBodySchema>;

export const fundDraftQuerySchema = z.object({
  estruturacao: z.uuid('Informe um id de estruturação válido'),
});

/** Merge parcial: ausente não muda; `null` limpa. `confirmar` marca o grupo como conferido. */
export const updateFundBodySchema = z.object({
  nome: z.string().trim().min(2, 'Dê um nome ao fundo').max(200).optional(),
  ...fundFields,
  confirmar: z.array(z.enum(FUND_SOURCE_GROUPS)).max(FUND_SOURCE_GROUPS.length).default([]),
  vigente_desde: requiredDay.nullable().optional(),
});
export type UpdateFundBody = z.output<typeof updateFundBodySchema>;

export const classIdParamsSchema = z.object({ id: z.uuid('Informe um id de classe válido') });

const classFees = z.object({ gestao: fee, administracao: fee, custodia: fee }).optional();

export const createClassBodySchema = z.object({
  nome: z.string().trim().min(2, 'Dê um nome à classe').max(120),
  tipo: z.enum(CLASS_KINDS, { message: 'Tipo de classe inválido' }),
  isin: clearableText(12),
  taxas: classFees,
  vigente_desde: requiredDay.nullable().optional(),
});
export type CreateClassBody = z.output<typeof createClassBodySchema>;

export const updateClassBodySchema = z.object({
  nome: z.string().trim().min(2, 'Dê um nome à classe').max(120).optional(),
  isin: clearableText(12),
  taxas: classFees,
});
export type UpdateClassBody = z.output<typeof updateClassBodySchema>;

export const endClassBodySchema = z.object({ encerrada_em: requiredDay });

export const classKindBodySchema = z.object({
  tipo: z.enum(CLASS_KINDS, { message: 'Tipo de classe inválido' }),
  motivo: z.string().trim().min(5, 'Diga o motivo (ao menos 5 letras)').max(1000),
});
export type ClassKindBody = z.output<typeof classKindBodySchema>;

/** O nome que uma fonte de arquivo dá ao fundo ou à classe. */
export const labelBodySchema = z.object({
  valor: z.string().trim().min(2, 'Informe o nome como a fonte escreve').max(200),
  fonte: z.enum(['xml_anbima', 'memoria_de_calculo', 'sistema_anterior'], {
    message: 'Escolha a fonte que usa esse nome',
  }),
});
export type LabelBody = z.output<typeof labelBodySchema>;

export const identifierIdParamsSchema = z.object({
  id: z.uuid('Informe um id de correspondência válido'),
});
