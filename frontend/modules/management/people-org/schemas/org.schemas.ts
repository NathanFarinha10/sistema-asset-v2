import { z } from 'zod';

/** Respostas de `/management/organization` (ADR 0012), validadas na borda. */

export const UNIT_KINDS = ['grupo', 'gestora', 'area', 'mesa'] as const;
export type UnitKind = (typeof UNIT_KINDS)[number];

const unitSchema = z.object({
  id: z.string(),
  slug: z.string(),
  tipo: z.enum(UNIT_KINDS),
  nome: z.string(),
  mae_id: z.string().nullable(),
  cnpj: z.string().nullable(),
  tipo_area: z.string().nullable(),
  especialidade: z.string().nullable(),
  gestora_id: z.string().nullable(),
  descricao: z.string().nullable(),
  desde: z.string().nullable(),
});
export type OrgUnit = z.infer<typeof unitSchema>;

const memberSchema = z.object({
  id: z.string(),
  usuario_id: z.string(),
  nome: z.string(),
  email: z.string(),
  unidade_id: z.string(),
  cargo_id: z.string(),
  cargo: z.string(),
  inicio: z.string().nullable(),
});
export type OrgMember = z.infer<typeof memberSchema>;

const deskFundSchema = z.object({
  id: z.string(),
  mesa_id: z.string(),
  fundo_id: z.string(),
  fundo_nome: z.string(),
  classe_id: z.string().nullable(),
  classe_nome: z.string().nullable(),
  papel: z.enum(['responsavel', 'participante']),
  parcela: z.number().nullable(),
  observacao: z.string().nullable(),
  inicio: z.string().nullable(),
});
export type DeskFund = z.infer<typeof deskFundSchema>;

const option = z.object({ id: z.string(), label: z.string() });

export const organizationResponseSchema = z.object({
  unidades: z.array(unitSchema),
  cargos: z.array(
    z.object({
      id: z.string(),
      nome: z.string(),
      descricao: z.string().nullable(),
      tipo_area: z.string().nullable(),
      ativo: z.boolean(),
    })
  ),
  pessoas: z.array(memberSchema),
  fundos: z.array(deskFundSchema),
  catalogos: z.object({
    tipos_de_unidade: z.array(z.string()),
    tipos_de_area: z.array(option),
    especialidades: z.array(option),
  }),
});
export type Organization = z.infer<typeof organizationResponseSchema>;
export type JobTitle = Organization['cargos'][number];
export type CatalogOption = z.infer<typeof option>;

export const directoryResponseSchema = z.object({
  usuarios: z.array(z.object({ id: z.string(), nome: z.string() })),
});

export const fundOptionsResponseSchema = z.object({
  fundos: z.array(z.object({ id: z.string(), nome: z.string(), cnpj: z.string() })),
});
export type FundOption = z.infer<typeof fundOptionsResponseSchema>['fundos'][number];

export const deskListResponseSchema = z.object({
  mesas: z.array(
    z.object({
      id: z.string(),
      slug: z.string(),
      nome: z.string(),
      especialidade: z.string().nullable(),
      gestora_id: z.string().nullable(),
    })
  ),
});
