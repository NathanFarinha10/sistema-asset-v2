import { z } from 'zod';

/** Respostas de `/registration/funds`, validadas na borda. */

const party = z.object({ cnpj: z.string().nullable(), nome: z.string().nullable() }).nullable();

const listItemSchema = z.object({
  id: z.string(),
  cnpj: z.string(),
  nome: z.string(),
  tipo_anbima: z.string().nullable(),
  gestora: party,
  administrador: party,
  classes_ativas: z.number(),
  classes_encerradas: z.number(),
  pendencias: z.array(z.string()),
});

export const fundListResponseSchema = z.object({
  fundos: z.array(listItemSchema),
  pendencias: z.object({
    com_pendencia: z.number(),
    sem_gestora: z.number(),
    tipo_de_classe_sugerido: z.number(),
    sem_tipo_anbima: z.number(),
  }),
});

const classSchema = z.object({
  id: z.string(),
  nome: z.string(),
  tipo: z.string(),
  origem_do_tipo: z.string(),
  encerrada: z.boolean(),
  vigente_desde: z.string().nullable(),
  vigente_ate: z.string().nullable(),
  identificadores: z.array(z.object({ tipo: z.string(), valor: z.string(), fonte: z.string() })),
});

export const fundDetailResponseSchema = z.object({
  fundo: listItemSchema.extend({
    custodiante: party,
    listado: z.boolean().nullable(),
    ticker: z.string().nullable(),
    condominio: z.string().nullable(),
    taxas: z.object({
      gestao: z.number().nullable(),
      administracao: z.number().nullable(),
      custodia: z.number().nullable(),
    }),
    vigente_desde: z.string().nullable(),
    conhecido_desde: z.string(),
    fontes_dos_campos: z.record(
      z.string(),
      z.object({ fonte: z.string(), autor: z.string().nullable(), em: z.string() })
    ),
    nomes_por_fonte: z.array(
      z.object({
        nome: z.string(),
        fonte: z.string(),
        visto_desde: z.string().nullable(),
        visto_ate: z.string().nullable(),
      })
    ),
    classes: z.array(classSchema),
  }),
});

export type FundListResponse = z.infer<typeof fundListResponseSchema>;
export type FundListItem = FundListResponse['fundos'][number];
export type FundDetail = z.infer<typeof fundDetailResponseSchema>['fundo'];
