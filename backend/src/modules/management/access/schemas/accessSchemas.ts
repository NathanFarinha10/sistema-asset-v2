import { z } from 'zod';

import { CAPABILITY_IDS, PAGE_ID_PATTERN, ROLE_NAMES } from '../utils/accessRules';

/** Parâmetros e corpos de `/management/access` (português, `snake_case`). */

const role = z.enum(ROLE_NAMES as [string, ...string[]], { message: 'Papel inválido' });
const capability = z.enum(CAPABILITY_IDS, { message: 'Capacidade inválida' });

export const meQuerySchema = z.object({
  papel: z.string().trim().min(1).max(80).optional(),
});
export type MeQuery = z.output<typeof meQuerySchema>;

export const roleParamsSchema = z.object({ papel: role });

export const roleCapabilityParamsSchema = z.object({ papel: role, capacidade: capability });
/** `concedida` nulo volta ao padrão do código. */
export const roleCapabilityBodySchema = z.object({ concedida: z.boolean().nullable() });

export const rolePageParamsSchema = z.object({
  papel: role,
  pagina_id: z.string().regex(PAGE_ID_PATTERN, 'Página inválida'),
});
/** `visivel` nulo volta ao padrão da página para o papel. */
export const rolePageBodySchema = z.object({ visivel: z.boolean().nullable() });

export const personParamsSchema = z.object({ id: z.uuid('Informe uma pessoa válida') });
export const personCapabilityParamsSchema = z.object({
  id: z.uuid('Informe uma pessoa válida'),
  capacidade: capability,
});
export const exceptionBodySchema = z.object({
  concedida: z.boolean(),
  motivo: z.string().trim().min(3, 'Diga o motivo, em poucas palavras').max(300),
});
