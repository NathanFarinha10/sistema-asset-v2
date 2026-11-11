import { z } from 'zod';

import { ENTITY_TYPES } from '../utils/correspondences';

export const correspondenceQuerySchema = z.object({
  busca: z.string().trim().max(120, 'A busca tem no máximo 120 caracteres').optional(),
  fonte: z.string().trim().max(60).optional(),
  tipo: z.string().trim().max(40).optional(),
  entidade: z.enum(ENTITY_TYPES, { message: 'Tipo de entidade inválido' }).optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  por_pagina: z.coerce.number().int().min(1).max(500).default(100),
});
export type CorrespondenceQuery = z.output<typeof correspondenceQuerySchema>;
