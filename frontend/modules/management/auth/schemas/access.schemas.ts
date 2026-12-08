import { z } from 'zod';

/** A resposta de `GET /management/access/me`, validada na borda. */
export const myAccessSchema = z.object({
  papel: z.string(),
  capacidades: z.array(z.string()),
  paginas: z.object({
    visiveis: z.array(z.string()),
    ocultas: z.array(z.string()),
  }),
});
export type MyAccess = z.infer<typeof myAccessSchema>;
