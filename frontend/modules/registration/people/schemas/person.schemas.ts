import { z } from 'zod';

/** Respostas de `/registration/people`, validadas na borda. */

export const PERSON_KINDS = ['pf', 'pj'] as const;
export const PERSON_ROLES = ['cotista', 'devedor', 'contraparte', 'prestador', 'contato'] as const;
export const KYC_STATES = [
  'nao_iniciado',
  'em_analise',
  'aprovado',
  'reprovado',
  'vencido',
] as const;
export const KYC_REGISTERED = ['nao_iniciado', 'em_analise', 'aprovado', 'reprovado'] as const;
export const RISK_LEVELS = ['baixo', 'medio', 'alto'] as const;
export const DOCUMENT_TYPES = [
  'identidade',
  'comprovante_endereco',
  'contrato_social',
  'procuracao',
  'ficha_cadastral',
  'kyc',
  'outro',
] as const;

export type PersonKind = (typeof PERSON_KINDS)[number];
export type PersonRole = (typeof PERSON_ROLES)[number];
export type KycState = (typeof KYC_STATES)[number];
export type KycRegistered = (typeof KYC_REGISTERED)[number];
export type RiskLevel = (typeof RISK_LEVELS)[number];
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

const kindSchema = z.enum(PERSON_KINDS);
const kycStateSchema = z.enum(KYC_STATES);
const riskSchema = z.enum(RISK_LEVELS);
const text = z.string().nullable();

const listItemSchema = z.object({
  id: z.string(),
  tipo: kindSchema,
  documento: text,
  documento_mascarado: z.boolean(),
  nome: z.string(),
  nome_fantasia: text,
  papeis: z.array(z.string()),
  kyc: kycStateSchema,
  kyc_validade: text,
  risco: riskSchema.nullable(),
  pendencias: z.array(z.string()),
});

export const personListResponseSchema = z.object({
  pessoas: z.array(listItemSchema),
  por_papel: z.object({
    cotista: z.number(),
    devedor: z.number(),
    contraparte: z.number(),
    prestador: z.number(),
    contato: z.number(),
  }),
  pendencias: z.object({
    sem_documento: z.number(),
    sem_papel: z.number(),
    kyc_pendente: z.number(),
    kyc_vencido: z.number(),
  }),
  com_pendencia: z.number(),
  total_na_busca: z.number(),
  paginacao: z.object({
    pagina: z.number(),
    por_pagina: z.number(),
    total: z.number(),
    total_paginas: z.number(),
  }),
});

export const INVESTOR_PROFILES = ['geral', 'qualificado', 'profissional'] as const;
export const SUITABILITY_LEVELS = ['conservador', 'moderado', 'arrojado'] as const;

export const personOptionsResponseSchema = z.object({
  fundos: z.array(
    z.object({
      id: z.string(),
      nome: z.string(),
      classes: z.array(z.object({ id: z.string(), nome: z.string() })).nullish(),
    })
  ),
  perfis_de_investidor: z.array(z.string()).nullish(),
  suitability: z.array(z.string()).nullish(),
});

const linkSchema = z.object({ id: z.string(), nome: text });

const detailSchema = z.object({
  id: z.string(),
  tipo: kindSchema,
  documento: text,
  documento_mascarado: z.boolean(),
  nome: z.string(),
  nome_fantasia: text,
  email: text,
  telefone: text,
  observacoes: text,
  encerrada: z.boolean(),
  kyc: z.object({
    situacao: kycStateSchema,
    registrada: z.enum(KYC_REGISTERED),
    data: text,
    validade: text,
    risco: riskSchema.nullable(),
    pep: z.boolean().nullable(),
  }),
  pendencias: z.array(z.string()),
  papeis: z.array(
    z.object({
      id: z.string(),
      papel: z.string(),
      detalhe: text,
      fundo: linkSchema.nullable(),
      de_quem: linkSchema.nullable(),
      classe: linkSchema.nullish(),
      distribuidor: linkSchema.nullish(),
      conta: z.string().nullish(),
      perfil_investidor: z.string().nullish(),
      suitability: z.string().nullish(),
      suitability_data: z.string().nullish(),
      desde: z.string(),
      ate: text,
      origem: z.string(),
    })
  ),
  contatos: z.array(z.object({ id: z.string(), nome: text, detalhe: text, desde: z.string() })),
  documentos: z.array(
    z.object({
      id: z.string(),
      tipo: z.string(),
      titulo: z.string(),
      data_ref: z.string(),
      validade: text,
      arquivo: z.object({ nome: z.string(), tamanho: z.number() }),
      guardado_por: text,
      guardado_em: z.string(),
      retirado_em: text,
      retirado_por: text,
      motivo_da_retirada: text,
    })
  ),
  no_cadastro: z
    .object({
      emissor: linkSchema.nullable(),
      fundo: z.object({ id: z.string(), nome: z.string() }).nullable(),
      prestador_de: z.array(
        z.object({ fundo_id: z.string(), fundo: z.string(), servicos: z.array(z.string()) })
      ),
    })
    .nullable(),
  vigente_desde: text,
  conhecido_desde: z.string(),
  fontes_dos_campos: z.record(
    z.string(),
    z.object({ fonte: z.string(), autor: text, em: z.string() })
  ),
});

export const personDetailResponseSchema = z.object({ pessoa: detailSchema });

export const personHistoryResponseSchema = z.object({
  historico: z.array(
    z.object({
      nome: text,
      nome_fantasia: text,
      kyc_situacao: text,
      kyc_validade: text,
      risco: text,
      vigente_desde: text,
      vigente_ate: text,
      conhecido_desde: z.string(),
      conhecido_ate: text,
      por: text,
    })
  ),
});

export const createdSchema = z.object({ id: z.string() });

export type PersonListResponse = z.infer<typeof personListResponseSchema>;
export type PersonListItem = PersonListResponse['pessoas'][number];
export type PersonOptions = z.infer<typeof personOptionsResponseSchema>;
export type PersonDetail = z.infer<typeof personDetailResponseSchema>['pessoa'];
export type PersonRoleEntry = PersonDetail['papeis'][number];
export type PersonDocument = PersonDetail['documentos'][number];
export type PersonHistory = z.infer<typeof personHistoryResponseSchema>['historico'];

/** O formulário de pessoa (novo e edição): tudo texto, como os campos da tela. */
export interface PersonForm {
  tipo: PersonKind;
  documento: string;
  nome: string;
  nome_fantasia: string;
  email: string;
  telefone: string;
  observacoes: string;
  kyc_situacao: KycRegistered;
  kyc_data: string;
  kyc_validade: string;
  risco: '' | RiskLevel;
  /** '' = não avaliado. */
  pep: '' | 'sim' | 'nao';
}

/** Papel atribuído a uma pessoa. */
export const roleFormSchema = z
  .object({
    papel: z.enum(PERSON_ROLES, { error: 'Escolha o papel.' }),
    detalhe: z.string().trim(),
    fundo_id: z.string(),
    de_quem_id: z.string(),
    desde: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data de início.'),
    /** Só no papel de cotista; vazio é "não informado". */
    classe_id: z.string(),
    distribuidor_id: z.string(),
    conta: z.string().trim(),
    perfil_investidor: z.string(),
    suitability: z.string(),
    suitability_data: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/, 'Informe a data do suitability.'),
  })
  .refine((f) => f.papel !== 'contato' || f.de_quem_id !== '', {
    message: 'Escolha de quem esta pessoa é contato.',
    path: ['de_quem_id'],
  });
export type RoleForm = z.input<typeof roleFormSchema>;

/** Documento da pessoa. */
export const documentFormSchema = z.object({
  tipo: z.enum(DOCUMENT_TYPES, { error: 'Escolha o tipo.' }),
  titulo: z.string().trim().min(1, 'Informe o título.'),
  data_ref: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data do documento.'),
  validade: z.string(),
});
export type DocumentForm = z.input<typeof documentFormSchema>;
