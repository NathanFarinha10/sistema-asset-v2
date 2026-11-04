import { z } from 'zod';

import { FUND_ISSUES } from '../utils/fundCatalog';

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
