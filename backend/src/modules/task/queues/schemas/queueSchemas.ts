import { z } from 'zod';

import { isValidArea } from '@shared/domain/areas';
import { recurrenceRuleSchema } from '@shared/domain/recurrence';
import { MAX_BUSINESS_DAYS_BEFORE } from '@shared/domain/reminders';

const area = z.string().refine(isValidArea, { message: 'Área inválida' });
const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');

export const PRIORITY_FROM_PT = {
  urgente: 'URGENT',
  alta: 'HIGH',
  media: 'MEDIUM',
  baixa: 'LOW',
} as const;

export const listItemsQuerySchema = z.object({
  visao: z
    .enum(['abertos', 'na_fila', 'comigo', 'fechados', 'fechados_comigo', 'todos'], {
      message: 'Visão inválida',
    })
    .default('abertos'),
  area: area.optional(),
  pendencias: z
    .enum(['true', 'false'], { message: 'Use true ou false' })
    .transform((value) => value === 'true')
    .optional(),
  tipo: z.string().trim().max(60).optional(),
  fundo: z.uuid('Informe um id de fundo válido').optional(),
});
export type ListItemsQuery = z.output<typeof listItemsQuerySchema>;

/** `?gestora=` : só as tarefas dos fundos desta gestora (CNPJ, 14 dígitos). */
export const summaryQuerySchema = z.object({
  gestora: z
    .string()
    .regex(/^\d{14}$/, 'Informe o CNPJ da gestora, com 14 dígitos')
    .optional(),
});
export type SummaryQuery = z.output<typeof summaryQuerySchema>;

export const itemIdParamsSchema = z.object({ id: z.uuid('Informe um id de item válido') });
export const documentIdParamsSchema = z.object({
  docId: z.uuid('Informe um id de documento válido'),
});

/** Retirar um documento pede o motivo: o arquivo continua guardado, e o histórico o registra. */
export const withdrawDocumentBodySchema = z.object({
  motivo: z.string().trim().min(5, 'Explique o motivo, com ao menos 5 caracteres').max(2000),
});
export type WithdrawDocumentBody = z.output<typeof withdrawDocumentBodySchema>;
export const recurrenceIdParamsSchema = z.object({ id: z.uuid('Identificador inválido') });
export const reminderIdParamsSchema = z.object({
  reminderId: z.uuid('Informe um id de lembrete válido'),
});

/**
 * A regra de lembrete da tarefa: N dias úteis antes do prazo, ou um dia fixo. Quem recebe é o
 * responsável da tarefa na hora em que o aviso vale.
 */
const reminderNote = z.string().trim().max(300).nullable().optional();
export const createReminderBodySchema = z.discriminatedUnion('tipo', [
  z.object({
    tipo: z.literal('antes_do_prazo'),
    dias_uteis_antes: z
      .number({ message: 'Informe quantos dias úteis antes do prazo' })
      .int('Use um número inteiro de dias')
      .min(0, 'Use zero ou mais dias úteis')
      .max(MAX_BUSINESS_DAYS_BEFORE, `Use até ${MAX_BUSINESS_DAYS_BEFORE} dias úteis`),
    nota: reminderNote,
  }),
  z.object({ tipo: z.literal('data_fixa'), data: isoDay, nota: reminderNote }),
]);
export type CreateReminderBody = z.output<typeof createReminderBodySchema>;

export const createItemBodySchema = z.object({
  titulo: z.string().trim().min(3, 'O título tem pelo menos 3 caracteres').max(200),
  descricao: z.string().trim().max(4000).nullable().optional(),
  area: area.nullable().optional(),
  prioridade: z.enum(['urgente', 'alta', 'media', 'baixa']).default('media'),
  prazo: isoDay.nullable().optional(),
  fundo_id: z.uuid('Informe um id de fundo válido').nullable().optional(),
  /** Fica com quem cria (sem área nem usuário, é sempre assim). */
  para_mim: z.boolean().optional(),
  /** Atribui direto a este usuário, sem fila; não vale junto de `area` nem de `para_mim`. */
  responsavel_id: z.uuid('Escolha o usuário').nullable().optional(),
  /** Tarefa recorrente: o prazo é a primeira ocorrência. */
  recorrencia: z
    .object({ regra: recurrenceRuleSchema, fim: isoDay.nullable().optional() })
    .nullable()
    .optional(),
});
export type CreateItemBody = z.output<typeof createItemBodySchema>;

export const QUEUE_ACTIONS_PT = [
  'puxar',
  'devolver',
  'aguardar',
  'retomar',
  'resolver',
  'cancelar',
  'reabrir',
  'mover',
  'delegar',
  'comentar',
] as const;

export const actionBodySchema = z
  .object({
    acao: z.enum(QUEUE_ACTIONS_PT, { message: 'Ação inválida' }),
    comentario: z.string().trim().max(4000).optional(),
    area: area.optional(),
    pessoa_id: z.uuid('Escolha a pessoa').optional(),
  })
  .refine((body) => body.acao !== 'mover' || !!body.area, {
    message: 'Informe a área de destino',
    path: ['area'],
  })
  .refine((body) => body.acao !== 'delegar' || !!body.pessoa_id, {
    message: 'Escolha a pessoa',
    path: ['pessoa_id'],
  });
export type ActionBody = z.output<typeof actionBodySchema>;
