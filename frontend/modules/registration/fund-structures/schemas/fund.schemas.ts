import { z } from 'zod';

import {
  accountSchema,
  classSheetSchema,
  effectiveSheetSchema,
  fundSheetSchema,
} from '@/shared/config/fundSheet';

/** Respostas de `/registration/funds`, validadas na borda. */

const party = z.object({ cnpj: z.string().nullable(), nome: z.string().nullable() }).nullable();

const fees = z.object({
  gestao: z.number().nullable(),
  administracao: z.number().nullable(),
  custodia: z.number().nullable(),
});

const listItemSchema = z.object({
  id: z.string(),
  cnpj: z.string(),
  nome: z.string(),
  tipo_anbima: z.string().nullable(),
  /** O tipo do fundo na lista: a classe ANBIMA da ficha (`fii`, `multimercado`...). */
  classe_anbima: z.string().nullable(),
  gestora: party,
  administrador: party,
  classes_ativas: z.number(),
  classes_encerradas: z.number(),
  pendencias: z.array(z.string()),
});

export const fundListResponseSchema = z.object({
  fundos: z.array(listItemSchema),
  pendencias: z.object({
    com_pendencia: z.number(),
    sem_gestora: z.number(),
    tipo_de_classe_sugerido: z.number(),
    sem_tipo_anbima: z.number(),
  }),
});

const classSchema = z.object({
  id: z.string(),
  nome: z.string(),
  tipo: z.string(),
  origem_do_tipo: z.string(),
  encerrada: z.boolean(),
  vigente_desde: z.string().nullable(),
  vigente_ate: z.string().nullable(),
  taxas: fees,
  ficha: classSheetSchema,
  ficha_efetiva: effectiveSheetSchema,
  identificadores: z.array(z.object({ tipo: z.string(), valor: z.string(), fonte: z.string() })),
});

export const fundDetailResponseSchema = z.object({
  fundo: listItemSchema.extend({
    custodiante: party,
    auditor: party,
    escriturador: party,
    distribuidor: party,
    listado: z.boolean().nullable(),
    /** Onde é listado (`bolsa`, `balcao_organizado`, `balcao`, `nao_listado`). */
    listagem: z.string().nullable(),
    /** O gestor do fundo, que é um usuário do sistema. */
    gestor_usuario: z.object({ id: z.string(), nome: z.string() }).nullable(),
    ticker: z.string().nullable(),
    condominio: z.string().nullable(),
    taxas: fees,
    prazos: z.object({
      aplicacao_cotizacao: z.number().nullable(),
      aplicacao_liquidacao: z.number().nullable(),
      resgate_cotizacao: z.number().nullable(),
      resgate_liquidacao: z.number().nullable(),
      contagem: z.string().nullable(),
    }),
    ficha: fundSheetSchema,
    contas: z.array(accountSchema),
    vigente_desde: z.string().nullable(),
    conhecido_desde: z.string(),
    fontes_dos_campos: z.record(
      z.string(),
      z.object({ fonte: z.string(), autor: z.string().nullable(), em: z.string() })
    ),
    nomes_por_fonte: z.array(
      z.object({
        nome: z.string(),
        fonte: z.string(),
        visto_desde: z.string().nullable(),
        visto_ate: z.string().nullable(),
      })
    ),
    classes: z.array(classSchema),
  }),
});

const span = {
  vigente_desde: z.string().nullable(),
  vigente_ate: z.string().nullable(),
  conhecido_desde: z.string(),
  conhecido_ate: z.string().nullable(),
  por: z.string().nullable(),
};

export const fundHistoryResponseSchema = z.object({
  criado_a_mao: z.boolean(),
  historico: z.array(
    z.object({
      nome: z.string(),
      gestora: z.string().nullable(),
      administrador: z.string().nullable(),
      taxas: fees,
      ...span,
    })
  ),
  historico_classes: z.array(
    z.object({
      classe_id: z.string(),
      nome: z.string(),
      tipo: z.string(),
      origem_do_tipo: z.string(),
      ...span,
    })
  ),
});

export type FundListResponse = z.infer<typeof fundListResponseSchema>;
export type FundListItem = FundListResponse['fundos'][number];
export type FundDetail = z.infer<typeof fundDetailResponseSchema>['fundo'];
export type FundClass = FundDetail['classes'][number];
export type FundHistory = z.infer<typeof fundHistoryResponseSchema>;

/* ------------------------------------ formulários ------------------------------------ */

const onlyDigits = (value: string) => value.replace(/\D/g, '');
const cnpjField = z
  .string()
  .transform(onlyDigits)
  .refine((v) => v === '' || v.length === 14, 'O CNPJ tem 14 dígitos');
/** Taxa em % ao ano, digitada com vírgula ou ponto; vazio = sem taxa. */
const feeField = z
  .string()
  .trim()
  .transform((v) => v.replace(',', '.'))
  .refine((v) => v === '' || (Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= 100), {
    message: 'A taxa é um percentual ao ano, entre 0 e 100',
  });
const daysField = z
  .string()
  .trim()
  .refine((v) => v === '' || /^\d{1,4}$/.test(v), 'O prazo é um número inteiro de dias');

const providerForm = z.object({ cnpj: cnpjField, nome: z.string().trim() });

export const fundFormSchema = z.object({
  cnpj: cnpjField.refine((v) => v.length === 14, 'O CNPJ tem 14 dígitos'),
  nome: z.string().trim().min(2, 'Dê um nome ao fundo'),
  tipo_anbima: z.string().trim(),
  /** O tipo do fundo na lista (FII, Multimercado...): a classe ANBIMA da ficha; vazio = não informado. */
  classe_anbima: z.string(),
  condominio: z.string(),
  /** Onde é listado; vazio = não informado. */
  listagem: z.string(),
  /** O id do usuário que é o gestor; vazio = nenhum. */
  gestor_usuario_id: z.string(),
  ticker: z.string().trim(),
  gestora: providerForm,
  administrador: providerForm,
  custodiante: providerForm,
  auditor: providerForm,
  escriturador: providerForm,
  distribuidor: providerForm,
  aplicacao_cotizacao: daysField,
  aplicacao_liquidacao: daysField,
  resgate_cotizacao: daysField,
  resgate_liquidacao: daysField,
  contagem: z.string(),
});
export type FundForm = z.input<typeof fundFormSchema>;
export type FundFormData = z.output<typeof fundFormSchema>;

const draftProvider = z.object({ cnpj: z.string().nullable(), nome: z.string().nullable() });

/** O rascunho do Novo fundo vindo de um fundo em estruturação de Oportunidades. */
export const fundDraftSchema = z.object({
  estruturacao_id: z.string(),
  nome: z.string(),
  taxa_gestao: z.number().nullable(),
  prestadores: z.object({
    administrador: draftProvider.optional(),
    custodiante: draftProvider.optional(),
    auditor: draftProvider.optional(),
    escriturador: draftProvider.optional(),
    distribuidor: draftProvider.optional(),
  }),
});
export type FundDraft = z.infer<typeof fundDraftSchema>;

export const classFormSchema = z.object({
  nome: z.string().trim().min(2, 'Dê um nome à subclasse'),
  tipo: z.string().min(1, 'Escolha o tipo'),
  isin: z.string().trim(),
  taxa_gestao: feeField,
  taxa_administracao: feeField,
  taxa_custodia: feeField,
  vigente_desde: z.string(),
});
export type ClassForm = z.input<typeof classFormSchema>;
