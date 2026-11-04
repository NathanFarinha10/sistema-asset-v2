import { z } from 'zod';

import { FILE_FILTERS } from '../utils/fileSummary';

export const listFilesQuerySchema = z.object({
  busca: z.string().trim().max(120, 'A busca tem no máximo 120 caracteres').optional(),
  filtro: z.enum(FILE_FILTERS, { message: 'Filtro inválido' }).optional(),
});
export type ListFilesQuery = z.output<typeof listFilesQuerySchema>;

export const fileIdParamsSchema = z.object({ id: z.uuid('Informe um id de arquivo válido') });

export const positionIdParamsSchema = z.object({
  id: z.uuid('Informe um id de carteira válido'),
});
