import { z } from 'zod';

import { REDEMPTION_KINDS, REDEMPTION_STATUSES } from '../utils/policy';

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');
const optionalDay = isoDay.nullish().transform((v) => v ?? null);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => v || null);

export const idParamsSchema = z.object({ id: z.uuid('Informe um id válido') });

export const runBodySchema = z.object({
  data: isoDay.optional(),
  /** Só este fundo; sem ele, todos os fundos. */
  fundo_id: z.uuid('Informe um id válido').optional(),
});
export type RunBody = z.output<typeof runBodySchema>;

export const suggestQuerySchema = z.object({
  pedido: isoDay,
  cotas: z.coerce.number().positive().optional(),
});
export type SuggestQuery = z.output<typeof suggestQuerySchema>;

export const listRedemptionsQuerySchema = z.object({
  fundo_id: z.uuid().optional(),
  situacao: z.enum(REDEMPTION_STATUSES, { message: 'Situação inválida' }).optional(),
});
export type ListRedemptionsQuery = z.output<typeof listRedemptionsQuerySchema>;

export const redemptionBodySchema = z.object({
  fundo_id: z.uuid('Escolha o fundo'),
  classe_id: z
    .uuid()
    .nullish()
    .transform((v) => v ?? null),
  tipo: z.enum(REDEMPTION_KINDS, { message: 'Escolha resgate ou entrada' }),
  // O papel de cotista de quem resgata, quando se sabe (pacote cotistas).
  papel_id: z
    .uuid()
    .nullish()
    .transform((v) => v ?? null),
  cliente: z.string().trim().min(2, 'Informe o cliente (distribuidor e conta)').max(300),
  codigo_pco: optionalText(80),
  data_do_pedido: optionalDay,
  data_de_cotizacao: optionalDay,
  data_de_liquidacao: isoDay,
  cotas: z
    .number()
    .positive('As cotas têm de ser positivas')
    .nullish()
    .transform((v) => v ?? null),
  resgate_total: z
    .boolean()
    .optional()
    .transform((v) => v === true),
  valor: z
    .number({ message: 'Informe o valor em R$' })
    .positive('O valor tem de ser positivo; o sinal vem do tipo'),
  observacao: optionalText(500),
});
export type RedemptionBody = z.output<typeof redemptionBodySchema>;

export const settleBodySchema = z.object({ nota: optionalText(500) });
export type SettleBody = z.output<typeof settleBodySchema>;

export const cancelBodySchema = z.object({
  motivo: z.string().trim().min(5, 'Diga por que o resgate foi cancelado').max(500),
});
export type CancelBody = z.output<typeof cancelBodySchema>;

export const policyBodySchema = z.object({
  fundo_id: z.uuid('Escolha o fundo'),
  caixa_minimo_pct: z
    .number({ message: 'Informe o caixa mínimo em % do PL' })
    .min(0, 'O caixa mínimo não pode ser negativo')
    .max(100, 'O caixa mínimo é um percentual do PL, até 100'),
  caixa_manual: z
    .number()
    .nullish()
    .transform((v) => v ?? null),
  considerar_plano: z.boolean({ message: 'Diga se as entradas do plano de ação contam' }),
  nota: z.string().trim().min(5, 'Diga de onde vem a política').max(1000),
  vigencia_desde: isoDay,
});
export type PolicyBody = z.output<typeof policyBodySchema>;

export const profileBodySchema = z.object({
  instrumento_id: z.uuid('Escolha o instrumento'),
  giro_diario: z
    .number()
    .positive('O giro diário tem de ser positivo')
    .nullish()
    .transform((v) => v ?? null),
  prazo_de_resgate: z
    .number()
    .int('O prazo é em dias inteiros')
    .min(0, 'O prazo não pode ser negativo')
    .max(3650)
    .nullish()
    .transform((v) => v ?? null),
  nota: z.string().trim().min(5, 'Diga de onde vem o número').max(1000),
  vigencia_desde: isoDay,
});
export type ProfileBody = z.output<typeof profileBodySchema>;

export const endProfileBodySchema = z.object({ ate: isoDay });
export type EndProfileBody = z.output<typeof endProfileBodySchema>;
