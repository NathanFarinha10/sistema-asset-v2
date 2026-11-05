import { z } from 'zod';

/** Respostas de `/investment/fund-overview`, `/investment/ingestion/positions/:id` e do cadastro. */

const positionSchema = z.object({
  carteira_id: z.string(),
  data: z.string(),
  fonte: z.string(),
  reconstrucao: z.boolean(),
  pl: z.number(),
  cota: z.number(),
  cotas: z.number(),
  concilia: z.boolean(),
});
export type PositionSummary = z.infer<typeof positionSchema>;

const classSchema = z.object({
  id: z.string(),
  nome: z.string(),
  tipo: z.string(),
  encerrada: z.boolean(),
  ultima_carteira: positionSchema.nullable(),
  dias_desde: z.number().nullable(),
  ultima_oficial: positionSchema.nullable(),
  livro: z
    .object({
      corte: z.string(),
      cota_gerencial: z
        .object({
          data: z.string(),
          cota: z.number().nullable(),
          pl: z.number(),
          selo: z.string(),
        })
        .nullable(),
    })
    .nullable(),
});

const fundSchema = z.object({
  id: z.string(),
  cnpj: z.string(),
  nome: z.string(),
  gestora: z.string().nullable(),
  administrador: z.string().nullable(),
  pl: z.number().nullable(),
  data_pl: z.string().nullable(),
  pl_ausente: z.enum(['sem_carteira', 'classe_sem_carteira', 'datas_diferentes']).nullable(),
  classes: z.array(classSchema),
});
export type FundOverview = z.infer<typeof fundSchema>;
export type FundClassOverview = FundOverview['classes'][number];

export const fundListResponseSchema = z.object({ data: z.string(), fundos: z.array(fundSchema) });

export const fundDetailResponseSchema = z.object({
  data: z.string(),
  fundo: fundSchema.extend({
    classes: z.array(classSchema.extend({ historico: z.array(positionSchema) })),
  }),
});
export type FundDetail = z.infer<typeof fundDetailResponseSchema>['fundo'];

/** A carteira do administrador (ou da reconstrução) com as linhas, como a ingestão a guarda. */
export const positionResponseSchema = z.object({
  carteira: z.object({
    id: z.string(),
    linhas: z.array(
      z.object({
        ordem: z.number(),
        bloco: z.string(),
        codigo: z.string().nullable(),
        isin: z.string().nullable(),
        descricao: z.string(),
        quantidade: z.number().nullable(),
        pu: z.number().nullable(),
        valor: z.number(),
        exposicao: z.string(),
        instrumento_id: z.string().nullable(),
      })
    ),
    provisoes: z.array(
      z.object({
        codigo: z.string().nullable(),
        sentido: z.string().nullable(),
        data: z.string().nullable(),
        valor: z.number().nullable(),
      })
    ),
  }),
});
export type PositionLines = z.infer<typeof positionResponseSchema>['carteira'];

/** O mínimo do cadastro que a aba Cadastro mostra (a edição fica em Cadastro › Fundos). */
export const registryResponseSchema = z.object({
  fundo: z.object({
    id: z.string(),
    cnpj: z.string(),
    nome: z.string(),
    tipo_anbima: z.string().nullable(),
    gestora: z.object({ cnpj: z.string().nullable(), nome: z.string().nullable() }).nullable(),
    administrador: z
      .object({ cnpj: z.string().nullable(), nome: z.string().nullable() })
      .nullable(),
    custodiante: z.object({ cnpj: z.string().nullable(), nome: z.string().nullable() }).nullable(),
    listado: z.boolean().nullable(),
    ticker: z.string().nullable(),
    condominio: z.string().nullable(),
    taxas: z.object({
      gestao: z.number().nullable(),
      administracao: z.number().nullable(),
      custodia: z.number().nullable(),
    }),
    classes: z.array(
      z.object({
        id: z.string(),
        nome: z.string(),
        tipo: z.string(),
        encerrada: z.boolean(),
        vigente_desde: z.string().nullable(),
        vigente_ate: z.string().nullable(),
        identificadores: z.array(z.object({ tipo: z.string(), valor: z.string() })),
      })
    ),
  }),
});
export type FundRegistry = z.infer<typeof registryResponseSchema>['fundo'];
