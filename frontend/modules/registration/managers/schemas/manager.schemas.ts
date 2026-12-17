import { z } from 'zod';

import { outsideCurrentSchema } from '@/shared/utils/documentStanding';

/** Respostas de `/registration/managers`, validadas na borda. */

export const MANAGER_STATUSES = ['ativa', 'suspensa', 'encerrada'] as const;
export const CVM_CATEGORIES = [
  'gestor_de_recursos',
  'administrador_fiduciario',
  'gestor_e_administrador',
] as const;
/** O que se escolhe ao registrar um responsável: um diretor, ou "outro" com o cargo digitado. */
export const OFFICER_ROLES = [
  'diretor_gestao',
  'diretor_compliance',
  'diretor_risco',
  'diretor_pld',
  'outro',
] as const;
export const DOCUMENT_TYPES = [
  'contrato_social',
  'ato_declaratorio_cvm',
  'adesao_anbima',
  'formulario_referencia',
  'politica_risco',
  'politica_compliance',
  'codigo_etica',
  'seguro',
  'certidao',
  'outro',
] as const;
export const MANAGER_ISSUES = [
  'sem_codigo_cvm',
  'sem_diretor_gestao',
  'sem_diretor_compliance',
  'sem_diretor_risco',
  'documento_vencido',
  'documento_a_vencer',
] as const;

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const managerListItemSchema = z.object({
  id: z.string(),
  slug: z.string(),
  nome: z.string(),
  cnpj: z.string().nullable(),
  razao_social: z.string().nullable(),
  situacao: z.enum(MANAGER_STATUSES),
  categoria_cvm: z.enum(CVM_CATEGORIES).nullable(),
  codigo_cvm: z.string().nullable(),
  codigo_anbima: z.string().nullable(),
  diretor_gestao: z.string().nullable(),
  fundos: z.number().int(),
  classes_ativas: z.number().int(),
  pendencias: z.array(z.enum(MANAGER_ISSUES)),
});
export type ManagerListItem = z.infer<typeof managerListItemSchema>;

export const managerListResponseSchema = z.object({
  total: z.number().int(),
  total_na_busca: z.number().int(),
  com_pendencia: z.number().int(),
  contagem_pendencias: z.record(z.string(), z.number().int()),
  gestoras: z.array(managerListItemSchema),
});
export type ManagerListResponse = z.infer<typeof managerListResponseSchema>;

const sourceSchema = z.object({
  fonte: z.string(),
  autor: z.string().nullable(),
  em: z.string(),
});

export const managerRecordSchema = z.object({
  razao_social: z.string().nullable(),
  codigo_cvm: z.string().nullable(),
  codigo_anbima: z.string().nullable(),
  categoria_cvm: z.enum(CVM_CATEGORIES).nullable(),
  ato_autorizacao: z.string().nullable(),
  data_autorizacao: isoDay.nullable(),
  inicio_atividades: isoDay.nullable(),
  situacao: z.enum(MANAGER_STATUSES),
  site: z.string().nullable(),
  email: z.string().nullable(),
  telefone: z.string().nullable(),
  endereco: z.string().nullable(),
  cidade: z.string().nullable(),
  uf: z.string().nullable(),
  cep: z.string().nullable(),
  observacoes: z.string().nullable(),
});
export type ManagerRecord = z.infer<typeof managerRecordSchema>;

export const officerSchema = z.object({
  id: z.string(),
  /** O código do diretor ou, nos outros cargos, o texto que foi digitado. */
  cargo: z.string(),
  nome: z.string(),
  email: z.string().nullable(),
  telefone: z.string().nullable(),
  desde: isoDay,
  ate: isoDay.nullable(),
  vigente: z.boolean(),
});
export type Officer = z.infer<typeof officerSchema>;

export const managedFundSchema = z.object({
  id: z.string(),
  nome: z.string(),
  cnpj: z.string(),
  tipo_anbima: z.string().nullable(),
  classes_ativas: z.number().int(),
});
export type ManagedFund = z.infer<typeof managedFundSchema>;

export const managerDocumentSchema = z.object({
  id: z.string(),
  tipo: z.enum(DOCUMENT_TYPES),
  titulo: z.string(),
  data_ref: isoDay,
  validade: isoDay.nullable(),
  validade_situacao: z.enum(['sem_validade', 'vigente', 'a_vencer', 'vencido']).nullable(),
  situacao: z.string(),
  arquivo: z.string(),
  tamanho: z.number(),
  enviado_por: z.string().nullable(),
  enviado_em: z.string(),
  retirado_em: z.string().nullable(),
  retirado_por: z.string().nullable(),
  motivo_retirada: z.string().nullable(),
});
export type ManagerDocument = z.infer<typeof managerDocumentSchema>;

export const managerDetailSchema = z.object({
  gestora: z.object({
    id: z.string(),
    slug: z.string(),
    nome: z.string(),
    cnpj: z.string().nullable(),
    na_organizacao_desde: isoDay.nullable(),
  }),
  tem_ficha: z.boolean(),
  cadastro: managerRecordSchema,
  fontes: z.record(z.string(), sourceSchema),
  pendencias: z.array(z.enum(MANAGER_ISSUES)),
  responsaveis: z.array(officerSchema),
  fundos: z.array(managedFundSchema),
  /** Só o que vale hoje; o resto está no Histórico da Governança da gestora. */
  documentos: z.array(managerDocumentSchema),
  fora_de_vigencia: outsideCurrentSchema,
});
export type ManagerDetail = z.infer<typeof managerDetailSchema>;

export const managerHistorySchema = z.object({
  historico: z.array(
    z.object({
      razao_social: z.string().nullable(),
      situacao: z.string(),
      codigo_cvm: z.string().nullable(),
      categoria_cvm: z.string().nullable(),
      vigente_desde: isoDay,
      vigente_ate: isoDay.nullable(),
      conhecido_desde: z.string(),
      conhecido_ate: z.string().nullable(),
      por: z.string().nullable(),
    })
  ),
});
export type ManagerHistory = z.infer<typeof managerHistorySchema>['historico'];

export const createdSchema = z.object({ id: z.string() });

/** O formulário da ficha: tudo texto, como se digita; vazio limpa o campo. */
export const managerFormSchema = z.object({
  razao_social: z.string().trim().max(200),
  codigo_cvm: z
    .string()
    .trim()
    .refine((v) => v === '' || /^\d{1,10}$/.test(v), 'O código CVM tem só dígitos (até 10)'),
  codigo_anbima: z
    .string()
    .trim()
    .refine(
      (v) => v === '' || /^[A-Za-z0-9]{1,20}$/.test(v),
      'O código ANBIMA tem só letras e números'
    ),
  categoria_cvm: z.union([z.enum(CVM_CATEGORIES), z.literal('')]),
  ato_autorizacao: z.string().trim().max(120),
  data_autorizacao: z.string(),
  inicio_atividades: z.string(),
  situacao: z.enum(MANAGER_STATUSES),
  site: z.string().trim().max(200),
  email: z
    .string()
    .trim()
    .max(200)
    .refine((v) => v === '' || z.email().safeParse(v).success, 'E-mail inválido'),
  telefone: z.string().trim().max(40),
  endereco: z.string().trim().max(200),
  cidade: z.string().trim().max(100),
  uf: z
    .string()
    .trim()
    .toUpperCase()
    .refine((v) => v === '' || /^[A-Z]{2}$/.test(v), 'A UF tem 2 letras'),
  cep: z
    .string()
    .trim()
    .refine((v) => v === '' || v.replace(/\D/g, '').length === 8, 'O CEP tem 8 dígitos'),
  observacoes: z.string().trim().max(4000),
});
export type ManagerForm = z.infer<typeof managerFormSchema>;

export const officerFormSchema = z
  .object({
    cargo: z.enum(OFFICER_ROLES),
    /** O nome do cargo, só quando `cargo` é "outro". */
    outro_cargo: z.string().trim().max(80, 'O cargo tem no máximo 80 caracteres'),
    nome: z.string().trim().min(2, 'Informe o nome').max(200),
    email: z
      .string()
      .trim()
      .max(200)
      .refine((v) => v === '' || z.email().safeParse(v).success, 'E-mail inválido'),
    telefone: z.string().trim().max(40),
    desde: z.string(),
  })
  .refine((form) => form.cargo !== 'outro' || form.outro_cargo.length >= 2, {
    message: 'Digite qual é o cargo',
    path: ['outro_cargo'],
  });
export type OfficerForm = z.infer<typeof officerFormSchema>;

export const documentFormSchema = z.object({
  tipo: z.enum(DOCUMENT_TYPES),
  titulo: z.string().trim().min(1, 'Dê um título').max(200),
  data_ref: z.string().min(1, 'Informe a data do documento'),
  validade: z.string(),
});
export type DocumentForm = z.infer<typeof documentFormSchema>;
