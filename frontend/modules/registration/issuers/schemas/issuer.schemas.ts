import { z } from 'zod';

/** Respostas de `/registration/issuers` e dos papéis do emissor, validadas na borda. */

const named = z.object({ id: z.string(), nome: z.string() });

const listItemSchema = z.object({
  id: z.string(),
  cnpj: z.string(),
  nome: z.string().nullable(),
  fundo_da_casa_id: z.string().nullable(),
  grupo: named.nullable(),
  setor: named.nullable(),
  rating_publico: z.string().nullable(),
  rating_agencia: z.string().nullable(),
  rating_data: z.string().nullable(),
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

/** As listas da tela: os grupos (com os emissores de cada um) e os setores. */
export const issuerOptionsResponseSchema = z.object({
  grupos: z.array(
    z.object({
      id: z.string(),
      nome: z.string(),
      observacoes: z.string().nullable(),
      desde: z.string().nullable(),
      emissores: z.array(
        z.object({ id: z.string(), nome: z.string().nullable(), cnpj: z.string() })
      ),
    })
  ),
  setores: z.array(named),
});

export const issuerHistoryResponseSchema = z.object({
  criado_a_mao: z.boolean(),
  historico: z.array(
    z.object({
      nome: z.string().nullable(),
      grupo: z.string().nullable(),
      setor: z.string().nullable(),
      rating_publico: z.string().nullable(),
      rating_agencia: z.string().nullable(),
      vigente_desde: z.string().nullable(),
      vigente_ate: z.string().nullable(),
      conhecido_desde: z.string(),
      conhecido_ate: z.string().nullable(),
      por: z.string().nullable(),
    })
  ),
});

export type IssuerListResponse = z.infer<typeof issuerListResponseSchema>;
export type IssuerDetail = z.infer<typeof issuerDetailResponseSchema>['emissor'];
export type IssuerInstruments = z.infer<typeof issuerInstrumentsResponseSchema>;
export type IssuerOptions = z.infer<typeof issuerOptionsResponseSchema>;
export type IssuerGroup = IssuerOptions['grupos'][number];
export type IssuerHistory = z.infer<typeof issuerHistoryResponseSchema>;

/** O formulário de novo emissor e de edição. */
export const issuerFormSchema = z
  .object({
    cnpj: z
      .string()
      .transform((v) => v.replace(/\D/g, ''))
      .refine((v) => v.length === 14, 'O CNPJ tem 14 dígitos'),
    nome: z.string().trim(),
    grupo_id: z.string(),
    setor_id: z.string(),
    rating_publico: z.string().trim(),
    rating_agencia: z.string().trim(),
    rating_data: z.string(),
  })
  .refine((f) => !f.rating_publico || (f.rating_agencia !== '' && f.rating_data !== ''), {
    message: 'O rating público pede a agência e a data',
    path: ['rating_agencia'],
  });
export type IssuerForm = z.input<typeof issuerFormSchema>;
