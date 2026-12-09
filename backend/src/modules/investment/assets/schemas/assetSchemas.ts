import { z } from 'zod';

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');

export const assetListQuerySchema = z.object({
  data: isoDay.optional(),
  conhecido: isoDay.optional(),
  busca: z.string().trim().max(120).optional(),
});
export type AssetListQuery = z.output<typeof assetListQuerySchema>;

export const assetIdParamsSchema = z.object({ id: z.uuid('Informe um id de ativo válido') });

export const assetDetailQuerySchema = z.object({
  data: isoDay.optional(),
  conhecido: isoDay.optional(),
});
export type AssetDetailQuery = z.output<typeof assetDetailQuerySchema>;

/**
 * A exposição por classe de ativo, da casa ou de um recorte de fundos: `fundos` traz os ids
 * separados por vírgula (quem sabe quais fundos são da gestora é o motor dos Big Numbers; este
 * módulo só filtra).
 */
export const MAX_EXPOSURE_FUNDS = 200;
export const assetExposureQuerySchema = assetDetailQuerySchema.extend({
  fundos: z
    .string()
    .optional()
    .transform((value) =>
      value
        ? [
            ...new Set(
              value
                .split(',')
                .map((id) => id.trim())
                .filter(Boolean),
            ),
          ]
        : undefined,
    )
    .pipe(
      z
        .array(z.uuid('Fundos: informe ids de fundo válidos'))
        .max(MAX_EXPOSURE_FUNDS, `Fundos: no máximo ${MAX_EXPOSURE_FUNDS}`)
        .optional(),
    ),
});
export type AssetExposureQuery = z.output<typeof assetExposureQuerySchema>;
