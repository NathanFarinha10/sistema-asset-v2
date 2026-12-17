import { z } from 'zod';

import { DOCUMENT_TYPES, FEE_BASES } from '../types/fund.types';

/** Respostas do cronograma de taxas, dos documentos e dos usuários do fundo, validadas na borda. */

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const usersResponseSchema = z.object({
  usuarios: z.array(z.object({ id: z.string(), nome: z.string() })),
});
export type FundUser = z.infer<typeof usersResponseSchema>['usuarios'][number];

export const feeTypeSchema = z.object({
  id: z.string(),
  codigo: z.string(),
  nome: z.string(),
  padrao: z.boolean(),
  ativo: z.boolean(),
});
export type FeeType = z.infer<typeof feeTypeSchema>;
export const feeTypesResponseSchema = z.object({ tipos: z.array(feeTypeSchema) });

export const feeSchema = z.object({
  id: z.string(),
  tipo: z.object({ id: z.string(), codigo: z.string(), nome: z.string() }),
  classe: z.object({ id: z.string(), nome: z.string().nullable() }).nullable(),
  taxa: z.number().nullable(),
  base: z.string(),
  minimo_mensal: z.number().nullable(),
  /** Os degraus dos primeiros meses: até o mês N vale esta taxa e/ou este mínimo; depois, a normal. */
  condicoes_iniciais: z.array(
    z.object({
      ate_mes: z.number(),
      taxa: z.number().nullable(),
      minimo_mensal: z.number().nullable(),
    })
  ),
  descricao: z.string(),
  observacoes: z.string().nullable(),
  desde: isoDay,
  ate: isoDay.nullable(),
  vigente: z.boolean(),
});
export type FundFee = z.infer<typeof feeSchema>;
export const feesResponseSchema = z.object({ taxas: z.array(feeSchema) });

export const fundDocumentSchema = z.object({
  id: z.string(),
  tipo: z.string(),
  titulo: z.string(),
  data_ref: isoDay,
  validade: isoDay.nullable(),
  validade_situacao: z.enum(['sem_validade', 'vigente', 'a_vencer', 'vencido']).nullable(),
  arquivo: z.string().nullable(),
  tamanho: z.number().nullable(),
  enviado_por: z.string().nullable(),
  enviado_em: z.string(),
  retirado_em: z.string().nullable(),
  retirado_por: z.string().nullable(),
  motivo_retirada: z.string().nullable(),
});
export type FundDocument = z.infer<typeof fundDocumentSchema>;
/** O que o Cadastro não mostra (está no Histórico do fundo): a contagem vem pronta da API. */
export const outsideCurrentSchema = z.object({
  vencidos: z.number(),
  substituidos: z.number(),
  retirados: z.number(),
  comunicados: z.number(),
});
export type OutsideCurrent = z.infer<typeof outsideCurrentSchema>;
export const fundDocumentsResponseSchema = z.object({
  documentos: z.array(fundDocumentSchema),
  fora_de_vigencia: outsideCurrentSchema,
});
export type FundDocumentList = z.infer<typeof fundDocumentsResponseSchema>;

export const extraProviderSchema = z.object({
  id: z.string(),
  cargo: z.string(),
  cnpj: z.string(),
  nome: z.string(),
  desde: isoDay,
  ate: isoDay.nullable(),
  vigente: z.boolean(),
});
export type ExtraProvider = z.infer<typeof extraProviderSchema>;
export const extraProvidersResponseSchema = z.object({
  prestadores: z.array(extraProviderSchema),
});

/** O formulário de "Adicionar prestador": o cargo é digitado, o prestador se acha pelo CNPJ. */
export const extraProviderFormSchema = z.object({
  cargo: z
    .string()
    .trim()
    .min(2, 'Digite o que o prestador faz no fundo')
    .max(80, 'O cargo tem no máximo 80 caracteres'),
  cnpj: z
    .string()
    .transform((v) => v.replace(/\D/g, ''))
    .refine((v) => v.length === 14, 'O CNPJ tem 14 dígitos'),
  nome: z.string().trim().min(2, 'Informe o nome do prestador').max(200),
  desde: z.string(),
});
export type ExtraProviderForm = z.input<typeof extraProviderFormSchema>;

export const createdSchema = z.object({ id: z.string() });

/**
 * Número digitado: com vírgula, o ponto é separador de milhar ("20.000,50"); sem vírgula, o ponto é
 * a casa decimal ("20000.5"). Vazio = sem valor.
 */
const brNumber = (value: string) =>
  value.includes(',') ? value.replace(/\./g, '').replace(',', '.') : value;

const numberText = (max: number, name: string) =>
  z
    .string()
    .trim()
    .transform(brNumber)
    .refine((v) => v === '' || (Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= max), {
      message: `${name}: informe um número de 0 a ${max}`,
    });

/** Percentual ao ano, digitado com vírgula ou ponto; vazio = sem valor. */
const rateText = (message: string) =>
  z
    .string()
    .trim()
    .transform((v) => v.replace(',', '.'))
    .refine((v) => v === '' || (Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= 100), {
      message,
    });

/** Quantos degraus de condição inicial uma taxa tem, no máximo; o mês final vai de 1 a 120. */
export const FEE_STEPS_MAX = 10;
const STEP_MONTH_MAX = 120;

/** Um degrau da condição inicial: até o mês N vale esta taxa e/ou este mínimo. */
const feeStepSchema = z.object({
  ate_mes: z.string().trim(),
  taxa: rateText('A taxa de cada degrau é um percentual ao ano, de 0 a 100'),
  minimo_mensal: numberText(1_000_000_000, 'O mínimo mensal do degrau'),
});
export type FeeStepRow = z.input<typeof feeStepSchema>;
const isBlankStep = (s: { ate_mes: string; taxa: string; minimo_mensal: string }) =>
  s.ate_mes === '' && s.taxa === '' && s.minimo_mensal === '';

/** O formulário da taxa: tudo texto, como se digita. */
export const feeFormSchema = z
  .object({
    tipo_id: z.string().min(1, 'Escolha o tipo de taxa'),
    classe_id: z.string(),
    base: z.enum(FEE_BASES),
    taxa: rateText('A taxa é um percentual ao ano, de 0 a 100'),
    minimo_mensal: numberText(1_000_000_000, 'O mínimo mensal'),
    /** Os degraus dos primeiros meses (até o mês 6, até o mês 12...); linha em branco é ignorada. */
    condicoes: z.array(feeStepSchema).max(FEE_STEPS_MAX, `São no máximo ${FEE_STEPS_MAX} degraus`),
    desde: z.string(),
    observacoes: z.string().trim().max(1000),
  })
  .refine((f) => f.taxa !== '' || f.minimo_mensal !== '', {
    message: 'Informe a taxa ao ano, o mínimo mensal, ou os dois',
    path: ['taxa'],
  })
  .superRefine((f, ctx) => {
    const months = new Set<number>();
    f.condicoes.forEach((step, index) => {
      if (isBlankStep(step)) return;
      const n = index + 1;
      const month = /^\d{1,3}$/.test(step.ate_mes) ? Number(step.ate_mes) : 0;
      if (month < 1 || month > STEP_MONTH_MAX) {
        ctx.addIssue({
          code: 'custom',
          message: `Degrau ${n}: diga até que mês ele vale, de 1 a ${STEP_MONTH_MAX}`,
          path: ['condicoes', index, 'ate_mes'],
        });
        return;
      }
      if (months.has(month)) {
        ctx.addIssue({
          code: 'custom',
          message: `Há dois degraus até o mês ${month}`,
          path: ['condicoes', index, 'ate_mes'],
        });
      }
      months.add(month);
      if (step.taxa === '' && step.minimo_mensal === '') {
        ctx.addIssue({
          code: 'custom',
          message: `Degrau ${n}: informe a taxa, o mínimo mensal, ou os dois`,
          path: ['condicoes', index, 'taxa'],
        });
      }
    });
  })
  .transform((f) => ({ ...f, condicoes: f.condicoes.filter((step) => !isBlankStep(step)) }));
export type FeeForm = z.input<typeof feeFormSchema>;
export type FeeFormData = z.output<typeof feeFormSchema>;

export const fundDocumentFormSchema = z.object({
  tipo: z.enum(DOCUMENT_TYPES),
  titulo: z.string().trim().min(1, 'Dê um título').max(200),
  data_ref: z.string().min(1, 'Informe a data do documento'),
  validade: z.string(),
});
export type FundDocumentForm = z.infer<typeof fundDocumentFormSchema>;
