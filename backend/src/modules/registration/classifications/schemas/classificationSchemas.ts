import { z } from 'zod';

import { TAXONOMY_AXIS_IDS } from '@shared/domain/classification';

const axis = z.enum(TAXONOMY_AXIS_IDS, { message: 'Eixo inválido' });
const optionalText = z.string().trim().max(1000).nullable().optional();

export const idParamsSchema = z.object({ id: z.uuid('Informe um id válido') });

export const createNodeBodySchema = z.object({
  eixo: axis,
  nome: z.string().trim().min(1, 'O nome é obrigatório').max(120),
  mae_id: z.uuid('Informe um id válido').nullable().optional(),
  descricao: optionalText,
});
export type CreateNodeBody = z.output<typeof createNodeBodySchema>;

export const updateNodeBodySchema = z
  .object({
    nome: z.string().trim().min(1, 'O nome não pode ser vazio').max(120).optional(),
    descricao: optionalText,
  })
  .refine((body) => Object.keys(body).length > 0, 'Informe ao menos um campo para mudar');
export type UpdateNodeBody = z.output<typeof updateNodeBodySchema>;

export const categoryDefaultBodySchema = z.object({
  categoria: z.string().regex(/^[a-z_]{2,40}$/, 'Categoria inválida'),
  no_id: z.uuid('Informe um id válido').nullable(),
});
export type CategoryDefaultBody = z.output<typeof categoryDefaultBodySchema>;

export const instrumentClassificationBodySchema = z.object({
  instrumento_id: z.uuid('Informe o ativo'),
  eixo: axis,
  no_id: z.uuid('Informe o valor'),
  observacao: optionalText,
});
export type InstrumentClassificationBody = z.output<typeof instrumentClassificationBodySchema>;

export const fundClassificationBodySchema = z.object({
  fundo_id: z.uuid('Informe o fundo'),
  classe_id: z.uuid('Informe um id válido').nullable().optional(),
  eixo: axis,
  no_id: z.uuid('Informe o valor'),
});
export type FundClassificationBody = z.output<typeof fundClassificationBodySchema>;

export const deskRuleBodySchema = z.object({
  no_id: z.uuid('Informe a classe de ativo'),
  mesa_id: z.uuid('Informe um id válido').nullable(),
});
export type DeskRuleBody = z.output<typeof deskRuleBodySchema>;

export const deskOverrideBodySchema = z.object({
  fundo_id: z.uuid('Informe o fundo'),
  instrumento_id: z.uuid('Informe o ativo'),
  mesa_id: z.uuid('Informe a mesa'),
  observacao: optionalText,
});
export type DeskOverrideBody = z.output<typeof deskOverrideBodySchema>;
