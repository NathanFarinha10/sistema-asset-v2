import { z } from 'zod';

import {
  AREA_KIND_IDS,
  DESK_FUND_ROLES,
  DESK_SPECIALTY_IDS,
  ORG_UNIT_KINDS,
} from '@shared/domain/organization';

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');
const name = z.string().trim().min(1, 'O nome é obrigatório').max(120);
const optionalText = z.string().trim().max(1000).nullable().optional();
const optionalId = z.uuid('Informe um id válido').nullable().optional();

export const idParamsSchema = z.object({ id: z.uuid('Informe um id válido') });

export const createUnitBodySchema = z.object({
  tipo: z.enum(ORG_UNIT_KINDS, { message: 'Tipo de unidade inválido' }),
  nome: name,
  mae_id: optionalId,
  cnpj: z.string().trim().max(18).nullable().optional(),
  tipo_area: z.enum(AREA_KIND_IDS, { message: 'Tipo de área inválido' }).nullable().optional(),
  especialidade: z
    .enum(DESK_SPECIALTY_IDS, { message: 'Especialidade inválida' })
    .nullable()
    .optional(),
  gestora_id: optionalId,
  descricao: optionalText,
});
export type CreateUnitBody = z.output<typeof createUnitBodySchema>;

export const updateUnitBodySchema = createUnitBodySchema
  .omit({ tipo: true })
  .partial()
  .refine((body) => Object.keys(body).length > 0, 'Informe ao menos um campo para mudar');
export type UpdateUnitBody = z.output<typeof updateUnitBodySchema>;

export const jobTitleBodySchema = z.object({
  nome: name,
  descricao: optionalText,
  tipo_area: z.enum(AREA_KIND_IDS, { message: 'Tipo de área inválido' }).nullable().optional(),
});
export type JobTitleBody = z.output<typeof jobTitleBodySchema>;

export const updateJobTitleBodySchema = jobTitleBodySchema
  .partial()
  .extend({ ativo: z.boolean().optional() })
  .refine((body) => Object.keys(body).length > 0, 'Informe ao menos um campo para mudar');
export type UpdateJobTitleBody = z.output<typeof updateJobTitleBodySchema>;

export const membershipBodySchema = z.object({
  usuario_id: z.uuid('Informe a pessoa'),
  unidade_id: z.uuid('Informe a unidade'),
  cargo_id: z.uuid('Informe o cargo'),
  inicio: isoDay.optional(),
});
export type MembershipBody = z.output<typeof membershipBodySchema>;

export const endBodySchema = z.object({ fim: isoDay.optional() });
export type EndBody = z.output<typeof endBodySchema>;

export const deskFundBodySchema = z.object({
  mesa_id: z.uuid('Informe a mesa'),
  fundo_id: z.uuid('Informe o fundo'),
  classe_id: optionalId,
  papel: z.enum(DESK_FUND_ROLES, { message: 'Papel inválido' }),
  parcela: z
    .number({ message: 'A parcela é um número' })
    .positive('A parcela tem de ser positiva')
    .max(100, 'A parcela vai até 100%')
    .nullable()
    .optional(),
  observacao: optionalText,
  inicio: isoDay.optional(),
});
export type DeskFundBody = z.output<typeof deskFundBodySchema>;
