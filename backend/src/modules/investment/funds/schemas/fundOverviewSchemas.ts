import { z } from 'zod';

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');

export const fundOverviewQuerySchema = z.object({
  data: isoDay.optional(),
  conhecido: isoDay.optional(),
  busca: z.string().trim().max(120).optional(),
});
export type FundOverviewQuery = z.output<typeof fundOverviewQuerySchema>;

export const fundIdParamsSchema = z.object({ id: z.uuid('Informe um id de fundo válido') });

export const fundDetailQuerySchema = z.object({
  data: isoDay.optional(),
  conhecido: isoDay.optional(),
  historico: z.coerce.number().int().min(1).max(250).default(30),
});
export type FundDetailQuery = z.output<typeof fundDetailQuerySchema>;

/** A gestora do filtro: o CNPJ (14 dígitos) ou "não informada" (pacote dashboard-geral). */
export const managerFilterSchema = z
  .string()
  .regex(/^(\d{14}|nao_informada)$/, 'Gestora: CNPJ com 14 dígitos ou nao_informada')
  .optional();

export const houseQuerySchema = z.object({
  data: isoDay.optional(),
  conhecido: isoDay.optional(),
  gestora: managerFilterSchema,
});
export type HouseQuery = z.output<typeof houseQuerySchema>;

export const fundAnalysisQuerySchema = z.object({
  classe: z.uuid('Informe a subclasse'),
  data: isoDay.optional(),
  conhecido: isoDay.optional(),
});
export type FundAnalysisQuery = z.output<typeof fundAnalysisQuerySchema>;

/** O relatório gerencial em PDF: a subclasse (sem ela, a que carrega a carteira) e a data-base. */
export const fundReportQuerySchema = z.object({
  classe: z.uuid('Informe a subclasse').optional(),
  data: isoDay.optional(),
  conhecido: isoDay.optional(),
});
export type FundReportQuery = z.output<typeof fundReportQuerySchema>;

export const fundPositionParamsSchema = z.object({
  id: z.uuid('Informe um id de fundo válido'),
  carteiraId: z.uuid('Informe um id de carteira válido'),
});

export const comparisonParamsSchema = fundPositionParamsSchema;
export const provisionsParamsSchema = fundPositionParamsSchema;

/** O código da provisão como o arquivo traz (os do BTG e da Vórtx são números curtos). */
export const provisionAliasParamsSchema = z.object({
  id: z.uuid('Informe um id de fundo válido'),
  codigo: z.string().trim().min(1, 'Informe o código da provisão').max(40),
});
export type ProvisionAliasParams = z.output<typeof provisionAliasParamsSchema>;

/** `apelido` vazio ou nulo limpa a identificação do código. */
export const provisionAliasBodySchema = z.object({
  apelido: z
    .string()
    .trim()
    .max(60, 'A identificação tem no máximo 60 caracteres')
    .nullable()
    .transform((value) => (value === null || value === '' ? null : value)),
});
export type ProvisionAliasBody = z.output<typeof provisionAliasBodySchema>;

export const classFeesParamsSchema = z.object({
  id: z.uuid('Informe um id de fundo válido'),
  classId: z.uuid('Informe uma subclasse válida'),
});

export const classFeesQuerySchema = z.object({
  /** A competência (AAAA-MM); sem ela, o mês de hoje. */
  mes: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use a competência no formato AAAA-MM')
    .optional(),
  /** A base de dias: 252 (padrão, só dia útil tem carteira), 360 ou 365. */
  base: z.coerce
    .number()
    .refine((value) => value === 252 || value === 360 || value === 365, 'Base: 252, 360 ou 365')
    .default(252),
});
export type ClassFeesQuery = z.output<typeof classFeesQuerySchema>;

export const classDifferencesQuerySchema = z.object({
  /** A competência (AAAA-MM); sem ela, o mês de hoje. */
  mes: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use a competência no formato AAAA-MM')
    .optional(),
});
export type ClassDifferencesQuery = z.output<typeof classDifferencesQuerySchema>;

/** Um dia que existe no calendário (a regex sozinha deixaria passar 31/02). */
const realDay = isoDay.refine(
  (value) =>
    !Number.isNaN(Date.parse(`${value}T00:00:00.000Z`)) &&
    new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value,
  'Informe uma data que exista',
);

/** O preço médio que o analista informa para uma posição (adendo de 15/12/2026 ao ADR 0008). */
export const createCostAnchorBodySchema = z.object({
  classe_id: z.uuid('Informe a subclasse'),
  instrumento_id: z.uuid('Informe o ativo'),
  /** O nome da posição como a carteira mostra, guardado para o histórico se ler sozinho. */
  descricao: z.string().trim().min(1, 'Informe o ativo').max(200),
  /** A posição vale ao fim deste dia. */
  data_base: realDay,
  quantidade: z.number().positive('A quantidade tem de ser maior que zero'),
  preco_medio: z.number().positive('O preço médio tem de ser maior que zero'),
  motivo: z
    .string()
    .trim()
    .min(3, 'Diga de onde vem o preço médio')
    .max(500, 'O motivo tem no máximo 500 caracteres'),
});
export type CreateCostAnchorBody = z.output<typeof createCostAnchorBodySchema>;

export const costAnchorParamsSchema = z.object({
  id: z.uuid('Informe um id de fundo válido'),
  anchorId: z.uuid('Informe um id de preço médio válido'),
});
export type CostAnchorParams = z.output<typeof costAnchorParamsSchema>;

export const annulCostAnchorBodySchema = z.object({
  motivo: z
    .string()
    .trim()
    .min(3, 'Diga por que anula o preço médio')
    .max(500, 'O motivo tem no máximo 500 caracteres'),
});
export type AnnulCostAnchorBody = z.output<typeof annulCostAnchorBodySchema>;
