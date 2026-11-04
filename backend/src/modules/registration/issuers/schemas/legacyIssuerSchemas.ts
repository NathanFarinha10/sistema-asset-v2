import { z } from 'zod';

/** `emissores.json` da exportação do sistema anterior: entrada externa, passa pelo Zod. */
export const legacyIssuersSchema = z
  .array(
    z.object({
      cnpj: z.string().regex(/^\d{14}$/, 'CNPJ com 14 dígitos, sem pontuação'),
      nome_conhecido: z.string().nullable(),
      e_fundo_da_casa: z.boolean(),
      papeis: z.array(
        z.object({
          chave: z.string(),
          descricao: z.string(),
          classe_anbima: z.string(),
          fontes: z.array(z.string()),
        }),
      ),
    }),
  )
  .min(1);
