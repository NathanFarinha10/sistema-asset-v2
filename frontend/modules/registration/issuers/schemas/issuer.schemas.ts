import { z } from 'zod';

/** Respostas de `/registration/issuers` e dos papéis do emissor, validadas na borda. */

const listItemSchema = z.object({
  id: z.string(),
  cnpj: z.string(),
  nome: z.string().nullable(),
  fundo_da_casa_id: z.string().nullable(),
  instrumentos: z.number(),
  pendencias: z.array(z.string()),
});

export const issuerListResponseSchema = z.object({
  emissores: z.array(listItemSchema),
  pendencias: z.object({ com_pendencia: z.number(), sem_nome: z.number() }),
});

export const issuerDetailResponseSchema = z.object({
  emissor: listItemSchema.extend({
    origem_do_nome: z.string().nullable(),
    vigente_desde: z.string().nullable(),
    conhecido_desde: z.string(),
  }),
});

/** Só o que o painel do emissor mostra de cada papel. */
export const issuerInstrumentsResponseSchema = z.object({
  instrumentos: z.array(
    z.object({
      id: z.string(),
      nome: z.string(),
      categoria: z.string(),
      identificadores: z.array(z.object({ tipo: z.string(), valor: z.string() })),
    })
  ),
  paginacao: z.object({ total: z.number() }),
});

export type IssuerListResponse = z.infer<typeof issuerListResponseSchema>;
export type IssuerDetail = z.infer<typeof issuerDetailResponseSchema>['emissor'];
export type IssuerInstruments = z.infer<typeof issuerInstrumentsResponseSchema>;
