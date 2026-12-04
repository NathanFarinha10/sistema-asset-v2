import { z } from 'zod';

/** Respostas de `/registration/providers`, validadas na borda. */

export const PROVIDER_STATUSES = ['ativo', 'suspenso', 'encerrado'] as const;
/** As funções que a ficha do fundo tem em campo próprio. */
export const FIXED_ROLES = [
  'administrador',
  'custodiante',
  'auditor',
  'escriturador',
  'distribuidor',
  'agencia_rating',
] as const;
/** O que se escolhe ao registrar um contrato: uma função fixa, ou "outro" com o texto digitado. */
export const CONTRACT_ROLES = [...FIXED_ROLES, 'outro'] as const;
export const DOCUMENT_TYPES = [
  'contrato',
  'aditivo',
  'nivel_de_servico',
  'due_diligence',
  'certidao',
  'politica',
  'outro',
] as const;
export const CONTRACT_STATES = [
  'a_iniciar',
  'vigente',
  'a_vencer',
  'vencido',
  'rescindido',
] as const;

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const providerListItemSchema = z.object({
  cnpj: z.string(),
  nome: z.string(),
  cadastrado: z.boolean(),
  razao_social: z.string().nullable(),
  situacao: z.enum(PROVIDER_STATUSES),
  codigo_cvm: z.string().nullable(),
  /** Os códigos das funções fixas e, nas outras, o texto que foi digitado. */
  funcoes: z.array(z.string()),
  fundos: z.number().int(),
  contratos_vigentes: z.number().int(),
});
export type ProviderListItem = z.infer<typeof providerListItemSchema>;

export const providerListResponseSchema = z.object({
  total: z.number().int(),
  total_na_busca: z.number().int(),
  contagem_funcoes: z.record(z.string(), z.number().int()),
  prestadores: z.array(providerListItemSchema),
});
export type ProviderListResponse = z.infer<typeof providerListResponseSchema>;

const sourceSchema = z.object({
  fonte: z.string(),
  autor: z.string().nullable(),
  em: z.string(),
});

export const providerRecordSchema = z.object({
  nome: z.string().nullable(),
  razao_social: z.string().nullable(),
  codigo_cvm: z.string().nullable(),
  codigo_anbima: z.string().nullable(),
  situacao: z.enum(PROVIDER_STATUSES),
  site: z.string().nullable(),
  email: z.string().nullable(),
  telefone: z.string().nullable(),
  endereco: z.string().nullable(),
  cidade: z.string().nullable(),
  uf: z.string().nullable(),
  cep: z.string().nullable(),
  observacoes: z.string().nullable(),
});
export type ProviderRecord = z.infer<typeof providerRecordSchema>;

export const contactSchema = z.object({
  id: z.string(),
  nome: z.string(),
  cargo: z.string().nullable(),
  email: z.string().nullable(),
  telefone: z.string().nullable(),
  desde: isoDay,
  ate: isoDay.nullable(),
  vigente: z.boolean(),
});
export type Contact = z.infer<typeof contactSchema>;

export const servedFundSchema = z.object({
  id: z.string(),
  nome: z.string(),
  funcoes: z.array(z.string()),
});
export type ServedFund = z.infer<typeof servedFundSchema>;

export const contractSchema = z.object({
  id: z.string(),
  /** O código da função ou o texto digitado. */
  funcao: z.string(),
  fundo_id: z.string().nullable(),
  fundo: z.string().nullable(),
  referencia: z.string(),
  inicio: isoDay,
  fim: isoDay.nullable(),
  aviso_previo_dias: z.number().int().nullable(),
  nivel_de_servico: z.string().nullable(),
  observacoes: z.string().nullable(),
  situacao: z.enum(CONTRACT_STATES),
  rescindido_em: isoDay.nullable(),
  motivo_rescisao: z.string().nullable(),
  rescindido_por: z.string().nullable(),
  criado_por: z.string().nullable(),
});
export type Contract = z.infer<typeof contractSchema>;

export const providerDocumentSchema = z.object({
  id: z.string(),
  tipo: z.enum(DOCUMENT_TYPES),
  titulo: z.string(),
  data_ref: isoDay,
  validade: isoDay.nullable(),
  validade_situacao: z.enum(['sem_validade', 'vigente', 'a_vencer', 'vencido']).nullable(),
  arquivo: z.string(),
  tamanho: z.number(),
  enviado_por: z.string().nullable(),
  enviado_em: z.string(),
  retirado_em: z.string().nullable(),
  retirado_por: z.string().nullable(),
  motivo_retirada: z.string().nullable(),
});
export type ProviderDocument = z.infer<typeof providerDocumentSchema>;

export const providerDetailSchema = z.object({
  prestador: z.object({
    cnpj: z.string(),
    nome: z.string(),
    cadastrado: z.boolean(),
    nomes_nos_fundos: z.array(z.string()),
    funcoes: z.array(z.string()),
  }),
  tem_ficha: z.boolean(),
  cadastro: providerRecordSchema,
  fontes: z.record(z.string(), sourceSchema),
  fundos: z.array(servedFundSchema),
  contatos: z.array(contactSchema),
  contratos: z.array(contractSchema),
  documentos: z.array(providerDocumentSchema),
});
export type ProviderDetail = z.infer<typeof providerDetailSchema>;

export const providerHistorySchema = z.object({
  historico: z.array(
    z.object({
      nome: z.string().nullable(),
      razao_social: z.string().nullable(),
      situacao: z.string(),
      codigo_cvm: z.string().nullable(),
      vigente_desde: isoDay,
      vigente_ate: isoDay.nullable(),
      conhecido_desde: z.string(),
      conhecido_ate: z.string().nullable(),
      por: z.string().nullable(),
    })
  ),
});
export type ProviderHistory = z.infer<typeof providerHistorySchema>['historico'];

export const createdSchema = z.object({ id: z.string() });
export const createdProviderSchema = z.object({ cnpj: z.string() });

const optionalEmail = z
  .string()
  .trim()
  .max(200)
  .refine((v) => v === '' || z.email().safeParse(v).success, 'E-mail inválido');

/** O formulário da ficha: tudo texto, como se digita; vazio limpa o campo. */
export const providerFormSchema = z.object({
  nome: z.string().trim().max(200),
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
  situacao: z.enum(PROVIDER_STATUSES),
  site: z.string().trim().max(200),
  email: optionalEmail,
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
export type ProviderForm = z.infer<typeof providerFormSchema>;

/** O prestador novo: CNPJ (a API confere os dígitos) e nome. */
export const newProviderFormSchema = z.object({
  cnpj: z
    .string()
    .trim()
    .refine((v) => v.replace(/\D/g, '').length === 14, 'O CNPJ tem 14 dígitos'),
  nome: z.string().trim().min(2, 'Informe o nome').max(200),
});
export type NewProviderForm = z.infer<typeof newProviderFormSchema>;

export const contactFormSchema = z.object({
  nome: z.string().trim().min(2, 'Informe o nome').max(200),
  cargo: z.string().trim().max(100),
  email: optionalEmail,
  telefone: z.string().trim().max(40),
  desde: z.string(),
});
export type ContactForm = z.infer<typeof contactFormSchema>;

export const contractFormSchema = z
  .object({
    funcao: z.enum(CONTRACT_ROLES),
    /** O que o prestador faz, só quando `funcao` é "outro". */
    outra_funcao: z.string().trim().max(80, 'A função tem no máximo 80 caracteres'),
    /** O fundo do contrato; vazio = vale para mais de um. */
    fundo_id: z.string(),
    referencia: z.string().trim().min(2, 'Informe o número ou o título do contrato').max(200),
    inicio: z.string(),
    fim: z.string(),
    aviso_previo_dias: z
      .string()
      .trim()
      .refine(
        (v) => v === '' || (/^\d{1,3}$/.test(v) && Number(v) <= 720),
        'O aviso prévio vai de 0 a 720 dias'
      ),
    nivel_de_servico: z.string().trim().max(2000),
    observacoes: z.string().trim().max(4000),
  })
  .refine((form) => form.funcao !== 'outro' || form.outra_funcao.length >= 2, {
    message: 'Digite o que o prestador faz',
    path: ['outra_funcao'],
  })
  .refine((form) => form.fim === '' || form.inicio === '' || form.fim >= form.inicio, {
    message: 'O fim do contrato é anterior ao começo',
    path: ['fim'],
  });
export type ContractForm = z.infer<typeof contractFormSchema>;

export const documentFormSchema = z.object({
  tipo: z.enum(DOCUMENT_TYPES),
  titulo: z.string().trim().min(1, 'Dê um título').max(200),
  data_ref: z.string().min(1, 'Informe a data do documento'),
  validade: z.string(),
});
export type DocumentForm = z.infer<typeof documentFormSchema>;
