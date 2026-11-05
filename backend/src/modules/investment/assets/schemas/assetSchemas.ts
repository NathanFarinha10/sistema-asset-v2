import { z } from 'zod';

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');

export const assetListQuerySchema = z.object({
  data: isoDay.optional(),
  conhecido: isoDay.optional(),
  mesa: z.string().trim().max(40).optional(),
  busca: z.string().trim().max(120).optional(),
});
export type AssetListQuery = z.output<typeof assetListQuerySchema>;

export const assetIdParamsSchema = z.object({ id: z.uuid('Informe um id de ativo válido') });

export const assetDetailQuerySchema = z.object({
  data: isoDay.optional(),
  conhecido: isoDay.optional(),
});
export type AssetDetailQuery = z.output<typeof assetDetailQuerySchema>;
