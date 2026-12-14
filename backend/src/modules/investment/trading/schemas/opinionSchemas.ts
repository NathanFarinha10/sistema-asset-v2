import { z } from 'zod';

import { richTextField } from '@shared/domain/richText';

import { OPINION_STATUSES } from '../utils/opinion';

const title = z.string().trim().min(1, 'O título é obrigatório').max(300, 'No máximo 300 letras');
const note = z
  .string()
  .trim()
  .max(2000, 'No máximo 2000 letras')
  .nullish()
  .transform((v) => v || null);
const optionalId = (label: string) =>
  z
    .uuid(`Informe um ${label} válido`)
    .nullish()
    .transform((v) => v ?? null);

export const listOpinionsQuerySchema = z.object({
  fundo_id: z.uuid('Informe um id de fundo válido').optional(),
  situacao: z.enum(OPINION_STATUSES, { message: 'Situação inválida' }).optional(),
  boleta_id: z.uuid('Informe um id de boleta válido').optional(),
  operacao_id: z.uuid('Informe um id de operação válido').optional(),
});
export type ListOpinionsQuery = z.output<typeof listOpinionsQuerySchema>;

/** Pedir (ou abrir) um parecer: com a boleta ou a operação de origem, o fundo vem delas. */
export const newOpinionBodySchema = z
  .object({
    fundo_id: optionalId('fundo'),
    boleta_id: optionalId('boleta'),
    operacao_id: optionalId('operação'),
    titulo: title.nullish().transform((v) => v ?? null),
    observacao: note,
    conteudo: richTextField('O parecer'),
  })
  .refine((body) => body.fundo_id || body.boleta_id || body.operacao_id, {
    message: 'Diga de que fundo, boleta ou operação é o parecer',
    path: ['fundo_id'],
  });
export type NewOpinionBody = z.output<typeof newOpinionBodySchema>;

export const opinionPatchBodySchema = z.object({
  titulo: title.optional(),
  conteudo: richTextField('O parecer').optional(),
});
export type OpinionPatchBody = z.output<typeof opinionPatchBodySchema>;

export const cancelOpinionBodySchema = z.object({
  motivo: z.string().trim().min(5, 'Diga o motivo (ao menos 5 letras)').max(1000),
});
export type CancelOpinionBody = z.output<typeof cancelOpinionBodySchema>;
