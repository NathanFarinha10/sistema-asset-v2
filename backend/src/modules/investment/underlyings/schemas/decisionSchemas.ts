import { z } from 'zod';

import { CREDIT_ANALYSIS_KINDS } from '../utils/creditAnalysis';
import { CREDIT_EXECUTION_STAGE_KEYS } from '../utils/execution';
import { CREDIT_CORRECTABLE_FIELDS } from '../utils/legacyCreditLoad';

/**
 * As escritas do analista sobre uma CCI (contrato externo em português `snake_case`). O motivo é
 * obrigatório em tudo que muda um número: sem motivo, a decisão não tem como ser revista.
 */

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');
const reason = z
  .string({ message: 'Diga o motivo' })
  .trim()
  .min(5, 'Diga o motivo (pelo menos 5 caracteres)')
  .max(1000);
const note = z
  .string()
  .trim()
  .max(1000)
  .transform((value) => value || null)
  .nullish()
  .transform((value) => value ?? null);

export const creditIdParamsSchema = z.object({ id: z.uuid('Informe um lastro válido') });
export const creditEventParamsSchema = z.object({
  id: z.uuid('Informe um lastro válido'),
  eventoId: z.uuid('Informe um marco válido'),
});
export const creditTransferParamsSchema = z.object({
  id: z.uuid('Informe um lastro válido'),
  repasseId: z.uuid('Informe um repasse válido'),
});
export const creditFieldParamsSchema = z.object({
  id: z.uuid('Informe um lastro válido'),
  campo: z.enum(CREDIT_CORRECTABLE_FIELDS, { message: 'Esse campo não aceita correção' }),
});

/** `POST /:id/analysis`: `valor: null` limpa a decisão. */
export const analysisBodySchema = z.object({
  tipo: z.enum(CREDIT_ANALYSIS_KINDS, { message: 'Tipo de decisão desconhecido' }),
  criterio: z.string().trim().min(1).max(80).optional(),
  valor: z.union([
    z.number(),
    z.string().max(40),
    z.boolean(),
    z.null(),
    z.object({ nota: z.number(), justificativa: z.string().max(1000).optional() }),
  ]),
  motivo: reason,
});
export type AnalysisBody = z.output<typeof analysisBodySchema>;

export const stageBodySchema = z.object({
  etapa: z.enum(CREDIT_EXECUTION_STAGE_KEYS, { message: 'Etapa desconhecida' }),
  data: isoDay,
  nota: note,
});
export type StageBody = z.output<typeof stageBodySchema>;

export const reasonBodySchema = z.object({ motivo: reason });
export type ReasonBody = z.output<typeof reasonBodySchema>;

/** `POST /:id/corrections`: o valor é número ou texto, conforme o campo. */
export const correctionBodySchema = z.object({
  campo: z.enum(CREDIT_CORRECTABLE_FIELDS, { message: 'Esse campo não aceita correção' }),
  valor: z.union([z.number(), z.string().trim().min(1).max(200)]),
  motivo: reason,
});
export type CorrectionBody = z.output<typeof correctionBodySchema>;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => value || null)
    .nullable()
    .optional();

/** `PUT /:id/collateral`: merge parcial (ausente não muda, `null` limpa). */
export const collateralBodySchema = z.object({
  tem_retencao: z.boolean().nullable().optional(),
  colateral_inicial: z.number().min(0).max(1_000_000_000).optional(),
  ltv_alvo: z.number().gt(0).max(100).nullable().optional(),
  janela_meses: z.number().int().min(1).max(60).nullable().optional(),
  proxima_reavaliacao: isoDay.nullable().optional(),
  valor_venda_forcada: z.number().min(0).max(10_000_000_000).nullable().optional(),
  data_laudo: isoDay.nullable().optional(),
  uf: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{2}$/, 'A UF tem duas letras')
    .nullable()
    .optional(),
  localizacao: optionalText(200),
  tipologia: optionalText(60),
  area_m2: z.number().min(0).max(10_000_000).nullable().optional(),
  pasta_url: optionalText(500),
  motivo: z.string().trim().max(1000).optional(),
});
export type CollateralBody = z.output<typeof collateralBodySchema>;

export const transferBodySchema = z.object({
  data: isoDay,
  valor: z.number().gt(0, 'O valor do repasse é maior que zero').max(1_000_000_000),
  nota: note,
});
export type TransferBody = z.output<typeof transferBodySchema>;

/** `POST /methodology/proposals`: só os parâmetros que este caminho permite mudar. */
export const methodologyProposalBodySchema = z.object({
  versao: z.string().trim().min(1, 'Dê um rótulo à versão').max(80),
  descricao: z.string().trim().max(1000).nullish(),
  motivo: reason,
  cobertura_minima: z.number().min(0).max(1).optional(),
  atraso_maximo_dias: z.number().int().min(0).max(3650).optional(),
  ltv_maximo: z.number().gt(0).max(200).optional(),
  arrasto_por_veiculo: z.boolean().optional(),
  percentuais_da_regua: z.record(z.string().min(1), z.number().min(0).max(100)).optional(),
});
export type MethodologyProposalBody = z.output<typeof methodologyProposalBodySchema>;
