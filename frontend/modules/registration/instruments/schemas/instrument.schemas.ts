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
    /** O nome do emissor no cadastro de emissores; `null` se não há ou não tem nome. */
    emissor_nome: z.string().nullable(),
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

/** A ficha de edição (`/registration/instruments/:id/record`). */
const historyRow = {
  vigente_desde: z.string().nullable(),
  vigente_ate: z.string().nullable(),
  conhecido_desde: z.string(),
  conhecido_ate: z.string().nullable(),
  por: z.string().nullable(),
};

export const instrumentRecordResponseSchema = z.object({
  ficha: z.object({
    criado_a_mao: z.boolean(),
    identificadores: z.array(
      z.object({ id: z.string(), tipo: z.string(), valor: z.string(), fonte: z.string() })
    ),
    historico: z.array(
      z.object({
        nome: z.string(),
        categoria: z.string(),
        mesa: z.string(),
        emissor_cnpj: z.string().nullable(),
        observacoes: z.string().nullable(),
        ...historyRow,
      })
    ),
    historico_identificadores: z.array(
      z.object({ tipo: z.string(), valor: z.string(), fonte: z.string(), ...historyRow })
    ),
    uso: z.object({
      linhas_do_administrador: z.number(),
      pernas_do_livro: z.number(),
      operacoes: z.number(),
      itens_de_ata: z.number(),
    }),
    unioes: z.array(
      z.object({
        id: z.string(),
        papel: z.enum(['saiu', 'ficou']),
        origem: z.object({ id: z.string(), nome: z.string().nullable() }),
        destino: z.object({ id: z.string(), nome: z.string().nullable() }),
        motivo: z.string(),
        unido_em: z.string(),
        pedido_por: z.string().nullable(),
        aprovado_por: z.string().nullable(),
        referencias_movidas: z.number(),
        desfeita_em: z.string().nullable(),
        motivo_da_separacao: z.string().nullable(),
      })
    ),
  }),
});
export type InstrumentRecord = z.infer<typeof instrumentRecordResponseSchema>['ficha'];

/** O formulário de novo instrumento e de edição. */
export const instrumentFormSchema = z.object({
  nome: z.string().trim().min(2, 'Dê um nome ao instrumento'),
  categoria: z.string().min(1, 'Escolha a categoria'),
  mesa: z.string(),
  emissor_cnpj: z
    .string()
    .transform((v) => v.replace(/\D/g, ''))
    .refine((v) => v === '' || v.length === 14, 'O CNPJ tem 14 dígitos'),
  observacoes: z.string().trim(),
  vigente_desde: z.string(),
});
export type InstrumentForm = z.input<typeof instrumentFormSchema>;
