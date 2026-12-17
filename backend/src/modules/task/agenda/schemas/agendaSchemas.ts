import { z } from 'zod';

import { isValidArea } from '@shared/domain/areas';
import { recurrenceRuleSchema } from '@shared/domain/recurrence';

import { DEFAULT_LEAD_DAYS, OBLIGATION_CATEGORIES } from '../utils/governance';
import { subjectCount, subjectOf } from '../utils/subject';
import { DOCUMENT_TYPES_BY_SUBJECT } from '../utils/subjectDocuments';

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => (v ? v : null));
const reason = z.string().trim().min(3, 'Diga o motivo').max(500);

export const idParamsSchema = z.object({ id: z.uuid('Identificador inválido') });

/**
 * De quem é o evento ou o documento: o fundo, a gestora (a unidade da organização) ou o ativo
 * (o instrumento). Na consulta vale no máximo um; ao criar, exatamente um.
 */
const subjectFields = {
  fundo_id: z.uuid('Escolha o fundo').optional(),
  gestora_id: z.uuid('Escolha a gestora').optional(),
  ativo_id: z.uuid('Escolha o ativo').optional(),
};
const AT_MOST_ONE = { message: 'Informe só um: fundo, gestora ou ativo' } as const;
const EXACTLY_ONE = { message: 'Informe o fundo, a gestora ou o ativo' } as const;

export const overviewQuerySchema = z
  .object({
    de: isoDay,
    ate: isoDay,
    ...subjectFields,
  })
  .refine((q) => subjectCount(q) <= 1, AT_MOST_ONE)
  .refine((q) => q.ate >= q.de, { message: 'O fim é anterior ao início', path: ['ate'] })
  .refine((q) => Date.parse(q.ate) - Date.parse(q.de) <= 400 * 86_400_000, {
    message: 'Escolha um intervalo de até 400 dias',
    path: ['ate'],
  });
export type OverviewQuery = z.output<typeof overviewQuerySchema>;

export const fundQuerySchema = z.object({ fundo_id: z.uuid('Escolha o fundo') });
export const optionalFundQuerySchema = z.object({ fundo_id: z.uuid().optional() });

/** Histórico: o sujeito é obrigatório (um só). */
export const subjectQuerySchema = z
  .object(subjectFields)
  .refine((q) => subjectCount(q) === 1, EXACTLY_ONE);
/** Eventos do sujeito (ou de todos, sem nenhum). */
export const optionalSubjectQuerySchema = z
  .object(subjectFields)
  .refine((q) => subjectCount(q) <= 1, AT_MOST_ONE);

export const createSeriesSchema = z
  .object({
    ...subjectFields,
    classe_id: z
      .uuid()
      .nullish()
      .transform((v) => v ?? null),
    titulo: z.string().trim().min(3, 'Dê um título').max(200),
    categoria: z.enum(OBLIGATION_CATEGORIES, { message: 'Categoria inválida' }),
    area: z.string().refine(isValidArea, 'Área inválida'),
    regra: recurrenceRuleSchema,
    inicio: isoDay,
    fim: isoDay.nullish().transform((v) => v ?? null),
    antecedencia_dias_uteis: z.number().int().min(0).max(60).default(DEFAULT_LEAD_DAYS),
    observacoes: optionalText(2000),
    modelo: optionalText(60),
  })
  .refine((s) => subjectCount(s) === 1, EXACTLY_ONE)
  .refine((s) => !s.classe_id || Boolean(s.fundo_id), {
    message: 'Só o fundo tem subclasse',
    path: ['classe_id'],
  })
  .refine((s) => !s.fim || s.fim >= s.inicio, {
    message: 'O fim é anterior ao início',
    path: ['fim'],
  });
export type CreateSeriesBody = z.output<typeof createSeriesSchema>;

export const reasonSchema = z.object({ motivo: reason });

export const closeOccurrenceSchema = z.object({
  situacao: z.enum(['cumprida', 'cancelada']),
  observacao: optionalText(1000),
});

/** Campos do documento: chegam em `multipart/form-data` (texto) ou em JSON. */
export const createDocumentSchema = z
  .object({
    ...subjectFields,
    classe_id: z
      .uuid()
      .nullish()
      .transform((v) => v || null),
    tipo: z.string().min(1, 'Escolha o tipo'),
    titulo: z.string().trim().min(1, 'Dê um título').max(200),
    data_ref: isoDay,
    resumo: optionalText(4000),
    contraparte: optionalText(200),
    vigencia_inicio: isoDay
      .nullish()
      .or(z.literal(''))
      .transform((v) => v || null),
    vigencia_fim: isoDay
      .nullish()
      .or(z.literal(''))
      .transform((v) => v || null),
    protocolo: optionalText(120),
    ocorrencia_id: z
      .uuid()
      .nullish()
      .or(z.literal(''))
      .transform((v) => v || null),
  })
  .refine((d) => subjectCount(d) === 1, EXACTLY_ONE)
  .refine(
    (d) => {
      const subject = subjectOf(d);
      return subject === null || DOCUMENT_TYPES_BY_SUBJECT[subject.kind].includes(d.tipo);
    },
    { message: 'Tipo de documento inválido', path: ['tipo'] },
  )
  .refine((d) => !d.vigencia_inicio || !d.vigencia_fim || d.vigencia_fim >= d.vigencia_inicio, {
    message: 'O fim da vigência é anterior ao início',
    path: ['vigencia_fim'],
  });
export type CreateDocumentBody = z.output<typeof createDocumentSchema>;
