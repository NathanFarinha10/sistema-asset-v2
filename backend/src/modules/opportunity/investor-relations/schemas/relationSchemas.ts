import { z } from 'zod';

import {
  AREA_IDS,
  CLASSIFICATION_IDS,
  INSTITUTION_TYPE_IDS,
  INTERACTION_KIND_IDS,
  PARTY_STAGE_IDS,
  PLAYER_TYPE_IDS,
  REGISTRY_IDS,
  RELATIONSHIP_STATUS_IDS,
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
  /** Só o funil de prospecção (quem tem etapa) ou só um dos cadastros. */
  funil: z.enum(['sim']).optional(),
  cadastro: z.enum(REGISTRY_IDS, { message: 'Cadastro inválido' }).optional(),
  situacao: z.enum(RELATIONSHIP_STATUS_IDS, { message: 'Situação inválida' }).optional(),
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
  responsavel_id: uuid('o responsável').nullable().optional(),
  observacoes: text(4000).nullable().optional(),
};

export const createPartyBodySchema = z.object({
  ...partyFields,
  /** prospeccao (padrão): nasce no funil; cadastro: entra direto no cadastro, como ativa. */
  entrada: z.enum(['prospeccao', 'cadastro']).optional(),
});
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

export const setStatusBodySchema = z.object({
  situacao: z.enum(RELATIONSHIP_STATUS_IDS, { message: 'Situação inválida' }),
  motivo: text(1000).optional(),
});
export type SetStatusBody = z.output<typeof setStatusBodySchema>;

/** Excluir pede o motivo (duplicado, lançado por engano…); fica guardado com quem excluiu. */
export const deleteBodySchema = z.object({
  motivo: z.string().trim().min(3, 'Informe o motivo da exclusão').max(1000),
});
export type DeleteBody = z.output<typeof deleteBodySchema>;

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
