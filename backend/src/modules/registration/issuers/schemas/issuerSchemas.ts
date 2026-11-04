import { z } from 'zod';

import { ISSUER_ISSUES } from '../utils/issuerCatalog';

const isoDay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD')
  .optional();

const asOfQuery = { data: isoDay, conhecido: isoDay };

export const listIssuersQuerySchema = z.object({
  ...asOfQuery,
  busca: z.string().trim().max(120, 'A busca tem no máximo 120 caracteres').optional(),
  pendencia: z
    .enum(['com_pendencia', ...ISSUER_ISSUES], { message: 'Pendência inválida' })
    .optional(),
});
export type ListIssuersQuery = z.output<typeof listIssuersQuerySchema>;

export const issuerIdParamsSchema = z.object({ id: z.uuid('Informe um id de emissor válido') });

export const issuerDetailQuerySchema = z.object(asOfQuery);
export type IssuerDetailQuery = z.output<typeof issuerDetailQuerySchema>;
