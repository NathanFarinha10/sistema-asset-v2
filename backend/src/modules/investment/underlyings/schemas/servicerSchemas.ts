import { z } from 'zod';

import {
  SERVICER_FIELD_KEYS,
  type ColumnMapping,
  type ServicerFieldKey,
} from '../utils/servicerSheet';

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');

/** Os campos do mapeamento no contrato externo (português, `snake_case`) e no código (inglês). */
export const FIELD_CONTRACT: Record<ServicerFieldKey, string> = {
  code: 'codigo',
  ifCode: 'codigo_if',
  debtor: 'devedor',
  vehicle: 'veiculo',
  balance: 'saldo_devedor',
  collateralValue: 'valor_garantia',
  overdueAmount: 'valor_inadimplente',
  daysPastDue: 'dias_atraso',
  paidInstallments: 'parcelas_pagas',
  totalInstallments: 'parcelas_total',
  behavior30: 'behavior_30',
  behavior60: 'behavior_60',
  behavior90: 'behavior_90',
  rate: 'taxa',
  indexer: 'indexador',
  duration: 'duration',
  maturity: 'vencimento',
  issuedOn: 'emissao',
  issuedAmount: 'valor_emissao',
  dataBase: 'data_base',
};

const KEY_OF_CONTRACT = new Map<string, ServicerFieldKey>(
  SERVICER_FIELD_KEYS.map((key) => [FIELD_CONTRACT[key], key]),
);

export const mappingToContract = (mapping: ColumnMapping): Record<string, string> =>
  Object.fromEntries(
    Object.entries(mapping).flatMap(([key, column]) =>
      column ? [[FIELD_CONTRACT[key as ServicerFieldKey], column]] : [],
    ),
  );

/** O mapeamento do corpo: um JSON `{ campo: "nome da coluna" }`, com os campos que o sistema conhece. */
const mappingField = z
  .string()
  .optional()
  .transform((text, ctx): ColumnMapping | undefined => {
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
    const mapping: ColumnMapping = {};
    for (const [field, column] of Object.entries(record.data)) {
      const key = KEY_OF_CONTRACT.get(field);
      if (!key) {
        ctx.addIssue({ code: 'custom', message: `Campo de mapeamento desconhecido: ${field}` });
        return z.NEVER;
      }
      mapping[key] = column;
    }
    return mapping;
  });

/** Os campos de texto que acompanham o arquivo no envio (multipart). */
export const servicerUploadBodySchema = z.object({
  mapeamento: mappingField,
  data_base: isoDay.optional(),
  veiculo_padrao: z.string().trim().min(1).max(200).optional(),
});
export type ServicerUploadBody = z.output<typeof servicerUploadBodySchema>;

export const servicerBatchParamsSchema = z.object({ id: z.uuid('Informe um lote válido') });
export type ServicerBatchParams = z.output<typeof servicerBatchParamsSchema>;

export const servicerListQuerySchema = z.object({
  limite: z.coerce
    .number({ message: 'O limite deve ser um número' })
    .int()
    .min(1)
    .max(200)
    .default(30),
});
export type ServicerListQuery = z.output<typeof servicerListQuerySchema>;
