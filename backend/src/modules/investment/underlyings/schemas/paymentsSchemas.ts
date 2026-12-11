import { z } from 'zod';

import {
  PAYMENT_LAYOUTS,
  type InstallmentFieldKey,
  type MonthlyFieldKey,
  type PaymentLayout,
  type PaymentMapping,
} from '../utils/creditPayments';

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');

/** Os campos do mapeamento no contrato externo (português, `snake_case`) e no código (inglês). */
const CONTRACT: {
  parcelas: Record<InstallmentFieldKey, string>;
  mensal: Record<MonthlyFieldKey, string>;
} = {
  parcelas: {
    code: 'codigo',
    vehicle: 'veiculo',
    dueDate: 'vencimento',
    dueAmount: 'valor_devido',
    paidAmount: 'valor_pago',
    paidOn: 'data_pagamento',
    asOf: 'data_base',
  },
  mensal: {
    vehicle: 'veiculo',
    month: 'mes',
    received: 'recebimentos',
    vintagePaid: 'safra_recebido',
    vintageOverdue: 'safra_inadimplente',
  },
};

export const contractFieldOf = (layout: PaymentLayout, key: string): string =>
  (CONTRACT[layout] as Record<string, string>)[key] ?? key;

/** O mapeamento no contrato externo → no código; devolve nulo se algum campo não existe no leiaute. */
export function mappingFromContract(
  layout: PaymentLayout,
  record: Record<string, string>,
): { mapping: PaymentMapping<string> } | { unknown: string } {
  const keyOf = new Map(
    Object.entries(CONTRACT[layout] as Record<string, string>).map(([key, field]) => [field, key]),
  );
  const mapping: PaymentMapping<string> = {};
  for (const [field, column] of Object.entries(record)) {
    const key = keyOf.get(field);
    if (!key) return { unknown: field };
    mapping[key] = column;
  }
  return { mapping };
}

export const mappingToContract = (
  layout: PaymentLayout,
  mapping: PaymentMapping<string>,
): Record<string, string> =>
  Object.fromEntries(
    Object.entries(mapping).flatMap(([key, column]) =>
      column ? [[contractFieldOf(layout, key), column]] : [],
    ),
  );

/** Os campos de texto que acompanham o arquivo no envio (multipart). */
export const paymentsUploadBodySchema = z.object({
  formato: z.enum(PAYMENT_LAYOUTS).optional(),
  mapeamento: z
    .string()
    .optional()
    .transform((text, ctx): Record<string, string> | undefined => {
      if (text === undefined || text.trim() === '') return undefined;
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        ctx.addIssue({ code: 'custom', message: 'O mapeamento precisa ser um JSON válido' });
        return z.NEVER;
      }
      const record = z.record(z.string(), z.string().trim().min(1)).safeParse(parsed);
      if (!record.success) {
        ctx.addIssue({ code: 'custom', message: 'O mapeamento é { campo: "nome da coluna" }' });
        return z.NEVER;
      }
      return record.data;
    }),
  data_base: isoDay.optional(),
});
export type PaymentsUploadBody = z.output<typeof paymentsUploadBodySchema>;

export const paymentsBatchParamsSchema = z.object({ id: z.uuid('Informe um lote válido') });
export type PaymentsBatchParams = z.output<typeof paymentsBatchParamsSchema>;

export const paymentsListQuerySchema = z.object({
  limite: z.coerce
    .number({ message: 'O limite deve ser um número' })
    .int()
    .min(1)
    .max(200)
    .default(30),
});
export type PaymentsListQuery = z.output<typeof paymentsListQuerySchema>;

export const paymentsTemplateQuerySchema = z.object({
  formato: z.enum(PAYMENT_LAYOUTS).default('parcelas'),
});
export type PaymentsTemplateQuery = z.output<typeof paymentsTemplateQuerySchema>;

export const paymentsSeriesQuerySchema = z.object({
  veiculo: z.string().trim().min(1).max(200).optional(),
  meses: z.coerce.number().int().min(3).max(60).default(15),
});
export type PaymentsSeriesQuery = z.output<typeof paymentsSeriesQuerySchema>;
