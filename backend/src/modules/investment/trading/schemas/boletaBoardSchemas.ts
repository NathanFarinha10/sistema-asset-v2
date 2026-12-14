import { z } from 'zod';

import { LINK_STATES } from '../utils/boletaBoard';

const isoDay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD')
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  }, 'Essa data não existe');

export const boardQuerySchema = z
  .object({
    de: isoDay.optional(),
    ate: isoDay.optional(),
    fundo_id: z.uuid('Informe um id de fundo válido').optional(),
    vinculo: z.enum(LINK_STATES, { message: 'Vínculo inválido' }).optional(),
  })
  .refine((q) => !q.de || !q.ate || q.de <= q.ate, {
    message: 'A data inicial não pode ser depois da final',
    path: ['de'],
  });
export type BoardQuery = z.output<typeof boardQuerySchema>;
