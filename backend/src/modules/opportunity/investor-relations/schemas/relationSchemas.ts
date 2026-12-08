import { z } from 'zod';

import {
  AREA_IDS,
  CLASSIFICATION_IDS,
  INSTITUTION_TYPE_IDS,
  INTERACTION_KIND_IDS,
  PARTY_STAGE_IDS,
  PLAYER_TYPE_IDS,
  TASK_COLUMN_IDS,
  TASK_PRIORITY_IDS,
} from '../utils/relationRules';

/** Os contratos de Relações com Investidores (português, `snake_case`). */

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');
const uuid = (label: string) => z.uuid(`Informe ${label} válido`);
const text = (max: number) => z.string().trim().max(max);
const email = z.string().trim().max(160).pipe(z.email('E-mail inválido'));

export const idParamsSchema = z.object({ id: uuid('um id') });

/** Os filtros da lista de relações; todos opcionais e combináveis. */
export const partiesQuerySchema = z.object({
  etapa: z.enum(PARTY_STAGE_IDS, { message: 'Etapa inválida' }).optional(),
  status: z.enum(['aberto', 'ganho', 'perdido'], { message: 'Status inválido' }).optional(),
  tipo: z.enum(PLAYER_TYPE_IDS, { message: 'Tipo de player inválido' }).optional(),
  instituicao: z.enum(INSTITUTION_TYPE_IDS, { message: 'Instituição inválida' }).optional(),
  area: z.enum(AREA_IDS, { message: 'Área de atuação inválida' }).optional(),
  classificacao: z.enum(CLASSIFICATION_IDS, { message: 'Classificação inválida' }).optional(),
  responsavel_id: uuid('o responsável').optional(),
});

export const searchQuerySchema = z.object({
  busca: z.string().trim().min(2, 'Digite ao menos 2 letras').max(80),
});

const partyFields = {
  nome: z.string().trim().min(2, 'Dê um nome à relação').max(200),
  documento: text(20).nullable().optional(),
  pessoa_id: uuid('a pessoa').nullable().optional(),
  tipo_player: z.enum(PLAYER_TYPE_IDS, { message: 'Tipo de player inválido' }),
  instituicoes: z.array(z.enum(INSTITUTION_TYPE_IDS)).max(9).optional(),
  areas: z.array(z.enum(AREA_IDS)).max(4).optional(),
  classificacao: z
    .enum(CLASSIFICATION_IDS, { message: 'Classificação inválida' })
    .nullable()
    .optional(),
  origem: text(200).nullable().optional(),
  site: text(200).nullable().optional(),
  cidade: text(120).nullable().optional(),
  ticket_estimado: z
    .number()
    .min(0, 'O valor não pode ser negativo')
    .max(1e13)
    .nullable()
    .optional(),
  responsavel_id: uuid('o responsável').nullable().optional(),
  observacoes: text(4000).nullable().optional(),
};

export const createPartyBodySchema = z.object(partyFields);
export type CreatePartyBody = z.output<typeof createPartyBodySchema>;

/** Merge parcial: ausente não muda; `null` limpa; a lista enviada substitui a anterior. */
export const updatePartyBodySchema = z
  .object(partyFields)
  .partial()
  .refine((body) => Object.keys(body).length > 0, 'Nada a mudar');
export type UpdatePartyBody = z.output<typeof updatePartyBodySchema>;

export const movePartyBodySchema = z.object({
  etapa: z.enum(PARTY_STAGE_IDS, { message: 'Etapa inválida' }),
  motivo: text(1000).optional(),
  nota: text(1000).optional(),
});
export type MovePartyBody = z.output<typeof movePartyBodySchema>;

const contactFields = {
  nome: z.string().trim().min(2, 'Dê um nome ao contato').max(160),
  cargo: text(120).nullable().optional(),
  email: email.nullable().optional(),
  telefone: text(40).nullable().optional(),
  principal: z.boolean().optional(),
  observacoes: text(2000).nullable().optional(),
};
export const createContactBodySchema = z.object(contactFields);
export type CreateContactBody = z.output<typeof createContactBodySchema>;
export const updateContactBodySchema = z
  .object(contactFields)
  .partial()
  .refine((body) => Object.keys(body).length > 0, 'Nada a mudar');
export type UpdateContactBody = z.output<typeof updateContactBodySchema>;

export const createInteractionBodySchema = z.object({
  tipo: z.enum(INTERACTION_KIND_IDS, { message: 'Tipo de interação inválido' }),
  resumo: z.string().trim().min(2, 'Escreva o que aconteceu').max(4000),
  /** AAAA-MM-DD; em branco, hoje. */
  data: day.optional(),
  contato_id: uuid('o contato').nullable().optional(),
});
export type CreateInteractionBody = z.output<typeof createInteractionBodySchema>;

/** Os filtros da lista de tarefas. */
export const tasksQuerySchema = z.object({
  responsavel_id: uuid('o responsável').optional(),
  relacao_id: uuid('a relação').optional(),
  /** Só as abertas (o quadro) ou todas; padrão: as abertas e as concluídas há 30 dias. */
  encerradas: z.enum(['sim', 'nao']).optional(),
});

const taskFields = {
  relacao_id: uuid('a relação'),
  contato_id: uuid('o contato').nullable().optional(),
  titulo: z.string().trim().min(2, 'Dê um título à tarefa').max(200),
  descricao: text(4000).nullable().optional(),
  coluna: z.enum(TASK_COLUMN_IDS, { message: 'Coluna inválida' }).optional(),
  prioridade: z.enum(TASK_PRIORITY_IDS, { message: 'Prioridade inválida' }).optional(),
  prazo: day.nullable().optional(),
  responsavel_id: uuid('o responsável').optional(),
};
export const createTaskBodySchema = z.object(taskFields);
export type CreateTaskBody = z.output<typeof createTaskBodySchema>;
export const updateTaskBodySchema = z
  .object(taskFields)
  .omit({ relacao_id: true, coluna: true })
  .partial()
  .refine((body) => Object.keys(body).length > 0, 'Nada a mudar');
export type UpdateTaskBody = z.output<typeof updateTaskBodySchema>;

export const moveTaskBodySchema = z.object({
  coluna: z.enum(TASK_COLUMN_IDS, { message: 'Coluna inválida' }),
});
export type MoveTaskBody = z.output<typeof moveTaskBodySchema>;
