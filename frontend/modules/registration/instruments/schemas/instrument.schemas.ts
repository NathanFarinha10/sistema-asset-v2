import { z } from 'zod';

/** Respostas de `/registration/instruments`, validadas na borda (AGENTS.md › Zod na borda). */

const identifierSchema = z.object({
  tipo: z.string(),
  valor: z.string(),
  fonte: z.string(),
  visto_desde: z.string().nullable(),
  visto_ate: z.string().nullable(),
});

const listItemSchema = z.object({
  id: z.string(),
  nome: z.string(),
  categoria: z.string(),
  molde: z.string(),
  mesa: z.string(),
  emissor_cnpj: z.string().nullable(),
  identificadores: z.array(identifierSchema),
  pendencias: z.array(z.string()),
});

export const instrumentListResponseSchema = z.object({
  instrumentos: z.array(listItemSchema),
  pendencias: z.object({
    com_pendencia: z.number(),
    sem_identificador: z.number(),
    uniao_pendente: z.number(),
    cota_sem_cnpj: z.number(),
  }),
  paginacao: z.object({
    pagina: z.number(),
    por_pagina: z.number(),
    total: z.number(),
    total_paginas: z.number(),
  }),
});

const proposalSchema = z.object({
  id: z.string(),
  motivo: z.string(),
  situacao: z.string(),
  destino_id: z.string().nullable(),
  criada_em: z.string(),
  instrumentos: z.array(z.object({ id: z.string(), nome: z.string(), papel: z.string() })),
});

const fieldSourceSchema = z.object({
  fonte: z.string(),
  autor: z.string().nullable(),
  em: z.string(),
});

export const instrumentDetailResponseSchema = z.object({
  instrumento: listItemSchema.extend({
    observacoes: z.string().nullable(),
    id_sistema_anterior: z.string().nullable(),
    vigente_desde: z.string().nullable(),
    conhecido_desde: z.string(),
    fontes_dos_campos: z.record(z.string(), fieldSourceSchema),
    propostas_de_uniao: z.array(proposalSchema),
  }),
});

export type InstrumentListResponse = z.infer<typeof instrumentListResponseSchema>;
export type InstrumentListItem = InstrumentListResponse['instrumentos'][number];
export type InstrumentDetail = z.infer<typeof instrumentDetailResponseSchema>['instrumento'];
export type InstrumentIdentifier = InstrumentListItem['identificadores'][number];
