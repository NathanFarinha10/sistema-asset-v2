import { z } from 'zod';

import { SERIES_KINDS } from '../utils/catalog';
import { CALENDAR_IDS, SERIES_CATEGORIES } from '../utils/references';

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');

export const seriesIdParamsSchema = z.object({ id: z.uuid('Informe um id de série válido') });
export const holidayIdParamsSchema = z.object({ id: z.uuid('Informe um id de feriado válido') });

export const pointsQuerySchema = z.object({
  limite: z.coerce.number().int().min(1).max(500).default(60),
});
export type PointsQuery = z.output<typeof pointsQuerySchema>;

export const createSeriesBodySchema = z.object({
  codigo: z.string().trim().toUpperCase().min(2, 'Dê um código à série').max(20),
  nome: z.string().trim().min(2, 'Dê um nome à série').max(120),
  tipo: z.enum(SERIES_KINDS, { message: 'Tipo de série inválido' }),
  numero_sgs: z
    .string()
    .trim()
    .regex(/^\d{1,6}$/, 'O número do SGS tem só dígitos'),
  unidade: z.string().trim().min(1, 'Informe a unidade').max(30),
  categoria: z.enum(SERIES_CATEGORIES, { message: 'Categoria inválida' }),
});
export type CreateSeriesBody = z.output<typeof createSeriesBodySchema>;

export const correctionBodySchema = z.object({
  data: isoDay,
  valor: z.number({ message: 'Informe o valor' }).finite(),
  motivo: z.string().trim().min(10, 'Explique a correção em pelo menos 10 caracteres').max(2000),
});
export type CorrectionBody = z.output<typeof correctionBodySchema>;

export const calendarQuerySchema = z.object({
  ano: z.coerce.number().int().min(2000).max(2100).optional(),
});
export type CalendarQuery = z.output<typeof calendarQuerySchema>;

export const holidayBodySchema = z.object({
  praca: z.enum(CALENDAR_IDS, { message: 'Praça inválida' }),
  data: isoDay,
  nome: z.string().trim().min(2, 'Dê um nome ao feriado').max(120),
});
export type HolidayBody = z.output<typeof holidayBodySchema>;
