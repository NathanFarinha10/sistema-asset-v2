import { z } from 'zod';

/** Respostas de `/task/queues`, validadas na borda. */

export const itemSchema = z.object({
  id: z.string(),
  /** O código sistêmico: número sequencial único, mostrado só como número. */
  codigo: z.number().int(),
  origem: z.string(),
  tipo: z.string(),
  titulo: z.string(),
  descricao: z.string().nullable(),
  area: z.string().nullable(),
  area_nome: z.string().nullable(),
  /** Quantos documentos vigentes (não retirados) a tarefa tem. */
  qtd_documentos: z.number().int(),
  responsavel: z.object({ id: z.string(), nome: z.string() }).nullable(),
  situacao: z.string(),
  prioridade: z.string(),
  prazo: z.string().nullable(),
  atrasado: z.boolean(),
  faixa_prazo: z.enum(['atrasado', 'hoje', 'proximos_dias', 'depois', 'sem_prazo']),
  na_fila_desde: z.string().nullable(),
  puxado_em: z.string().nullable(),
  espera_dias: z.number().nullable(),
  assunto: z.object({
    tipo: z.string().nullable(),
    id: z.string().nullable(),
    rotulo: z.string().nullable(),
  }),
  fundo_id: z.string().nullable(),
  /** A gestora da tarefa é a do fundo; a tarefa sem fundo não tem gestora. */
  gestora: z.object({ cnpj: z.string(), nome: z.string().nullable() }).nullable(),
  detalhes: z.record(z.string(), z.unknown()),
  onde_resolver: z.string().nullable(),
  recorrencia: z
    .object({
      id: z.string(),
      regra: z.object({ descricao: z.string() }),
      fim: z.string().nullable(),
      encerrada: z.boolean(),
    })
    .nullable(),
  criado_por: z.string().nullable(),
  criado_em: z.string(),
  fechado_em: z.string().nullable(),
});
export type QueueItem = z.infer<typeof itemSchema>;

export const itemListResponseSchema = z.object({
  itens: z.array(itemSchema),
  hoje: z.string(),
  limite: z.number(),
});
export type ItemListResponse = z.infer<typeof itemListResponseSchema>;

export const summaryResponseSchema = z.object({
  /** As gestoras que a pessoa enxerga, com o que cada uma tem em aberto. */
  gestoras: z.array(
    z.object({
      cnpj: z.string(),
      nome: z.string().nullable(),
      abertas: z.number(),
      na_fila: z.number(),
    })
  ),
  filas: z.array(
    z.object({
      area: z.string(),
      nome: z.string(),
      na_fila: z.number(),
      com_alguem: z.number(),
      atrasados: z.number(),
      espera_max_dias: z.number().nullable(),
      espera_media_dias: z.number().nullable(),
      proximos: z.array(itemSchema),
    })
  ),
});
export type QueueSummary = z.infer<typeof summaryResponseSchema>['filas'][number];
export type QueueManager = z.infer<typeof summaryResponseSchema>['gestoras'][number];

/** Um documento anexado à tarefa; o retirado continua na lista, marcado, com quem e por quê. */
export const taskDocumentSchema = z.object({
  id: z.string(),
  arquivo: z.string(),
  tamanho: z.number(),
  tipo: z.string(),
  enviado_por: z.string().nullable(),
  enviado_em: z.string(),
  retirado_em: z.string().nullable(),
  retirado_por: z.string().nullable(),
  motivo_retirada: z.string().nullable(),
});
export type TaskDocument = z.infer<typeof taskDocumentSchema>;

/** A regra de lembrete da tarefa: quando avisar o responsável no sino. */
export const taskReminderSchema = z.object({
  id: z.string(),
  tipo: z.enum(['antes_do_prazo', 'data_fixa']),
  dias_uteis_antes: z.number().nullable(),
  data: z.string().nullable(),
  /** O dia em que o aviso passa a valer; nulo enquanto a tarefa não tem prazo. */
  avisa_em: z.string().nullable(),
  /** A regra em uma frase, escrita pela API. */
  descricao: z.string(),
  nota: z.string().nullable(),
  criado_por: z.string().nullable(),
  criado_em: z.string(),
});
export type TaskReminder = z.infer<typeof taskReminderSchema>;

/** O que se pede ao criar o lembrete: N dias úteis antes do prazo, ou um dia fixo. */
export type NewReminderPayload =
  | { tipo: 'antes_do_prazo'; dias_uteis_antes: number; nota?: string | null }
  | { tipo: 'data_fixa'; data: string; nota?: string | null };

export const itemDetailResponseSchema = z.object({
  item: itemSchema.extend({
    referencia: z.unknown().nullable(),
    documentos: z.array(taskDocumentSchema),
    lembretes: z.array(taskReminderSchema),
    eventos: z.array(
      z.object({
        tipo: z.string(),
        de: z.string().nullable(),
        para: z.string().nullable(),
        comentario: z.string().nullable(),
        por: z.object({ id: z.string(), nome: z.string() }).nullable(),
        em: z.string(),
      })
    ),
  }),
});
export type QueueItemDetail = z.infer<typeof itemDetailResponseSchema>['item'];

export const peopleResponseSchema = z.object({
  pessoas: z.array(
    z.object({
      id: z.string(),
      nome: z.string(),
      areas: z.array(z.object({ area: z.string(), nome: z.string() })),
    })
  ),
});
export type QueuePerson = z.infer<typeof peopleResponseSchema>['pessoas'][number];

/** O formulário da nova tarefa. */
export const newTaskSchema = z
  .object({
    titulo: z.string().trim().min(3, 'O título tem pelo menos 3 letras').max(200),
    descricao: z.string().trim().max(4000),
    /** A atribuição: para mim, na fila de uma área ou direto para um usuário. */
    destino: z.enum(['comigo', 'area', 'usuario']),
    area: z.string(),
    /** O usuário que recebe a tarefa, quando a atribuição é `usuario`. */
    usuario: z.string(),
    prioridade: z.enum(['urgente', 'alta', 'media', 'baixa']),
    prazo: z.string(),
    repete: z.boolean(),
    fim: z.string(),
  })
  .refine((t) => t.destino !== 'area' || t.area !== '', {
    message: 'Escolha a área',
    path: ['area'],
  })
  .refine((t) => t.destino !== 'usuario' || t.usuario !== '', {
    message: 'Escolha o usuário',
    path: ['usuario'],
  })
  .refine((t) => !t.repete || t.prazo !== '', {
    message: 'A tarefa recorrente precisa do prazo da primeira ocorrência',
    path: ['prazo'],
  });
export type NewTaskForm = z.infer<typeof newTaskSchema>;
