import { z } from 'zod';

import { cnpjDigits } from '@shared/domain/cnpj';

import { CLASS_KINDS } from '../types/fundStructure.types';
import { FUND_ISSUES } from '../utils/fundCatalog';
import { ACCOUNT_KINDS, ACCOUNT_TYPES } from '../utils/fundAccount';
import { FUND_SOURCE_GROUPS, LISTING_VENUES } from '../utils/fundEdit';
import {
  ANBIMA_CLASSES,
  HURDLE_KINDS,
  PERFORMANCE_METHODS,
  PERFORMANCE_PERIODS,
  TARGET_AUDIENCES,
  TAXATION_REGIMES,
} from '../utils/fundSheet';

const isoDay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD')
  .optional();

const asOfQuery = { data: isoDay, conhecido: isoDay };

export const listFundsQuerySchema = z.object({
  ...asOfQuery,
  busca: z.string().trim().max(120, 'A busca tem no máximo 120 caracteres').optional(),
  gestora: z
    .string()
    .regex(/^\d{14}$/, 'Informe o CNPJ da gestora com 14 dígitos, sem pontuação')
    .optional(),
  pendencia: z
    .enum(['com_pendencia', ...FUND_ISSUES], { message: 'Pendência inválida' })
    .optional(),
});
export type ListFundsQuery = z.output<typeof listFundsQuerySchema>;

export const fundIdParamsSchema = z.object({ id: z.uuid('Informe um id de fundo válido') });

export const fundDetailQuerySchema = z.object(asOfQuery);
export type FundDetailQuery = z.output<typeof fundDetailQuerySchema>;

/* ------------------------------------ escrita ------------------------------------ */

const requiredDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');
const cnpj = z
  .string()
  .transform(cnpjDigits)
  .refine((v) => v.length === 14, 'O CNPJ tem 14 dígitos');
/** Texto que pode ser limpo: `null` ou vazio limpa; ausente não muda. */
const clearableText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => (v === '' ? null : v));
/** Taxa em % ao ano. */
const fee = z
  .number({ message: 'A taxa é um número' })
  .min(0, 'A taxa não pode ser negativa')
  .max(100, 'A taxa é em % ao ano')
  .nullable()
  .optional();
const days = z
  .number({ message: 'O prazo é um número de dias' })
  .int('O prazo é um número inteiro de dias')
  .min(0, 'O prazo não pode ser negativo')
  .max(3650, 'O prazo passa de dez anos')
  .nullable()
  .optional();
const provider = z
  .object({ cnpj: cnpj.nullable(), nome: clearableText(200).transform((v) => v ?? null) })
  .nullable()
  .optional();

/** Valor em reais. */
const money = z
  .number({ message: 'O valor é um número' })
  .min(0, 'O valor não pode ser negativo')
  .nullable()
  .optional();

/** A taxa de performance inteira: ela vale em bloco; `null` limpa. */
const performance = z
  .object({
    taxa: z.number().min(0, 'A taxa não pode ser negativa').max(100, 'A taxa é em %').nullable(),
    regua: z
      .object({
        forma: z.enum(HURDLE_KINDS, { message: 'Escolha a forma da régua' }),
        indice: z.string().trim().min(2, 'Escolha o índice da régua').max(20),
        valor: z.number().nullable(),
      })
      .nullable(),
    periodicidade: z.enum(PERFORMANCE_PERIODS, { message: 'Periodicidade inválida' }).nullable(),
    metodo: z.enum(PERFORMANCE_METHODS, { message: 'Método inválido' }).nullable(),
    linha_dagua: z.boolean().nullable(),
  })
  .nullable()
  .optional();

const termsBody = z
  .object({
    aplicacao_cotizacao: z.number().int().min(0).max(3650).nullable().optional(),
    aplicacao_liquidacao: z.number().int().min(0).max(3650).nullable().optional(),
    resgate_cotizacao: z.number().int().min(0).max(3650).nullable().optional(),
    resgate_liquidacao: z.number().int().min(0).max(3650).nullable().optional(),
    contagem: z.enum(['uteis', 'corridos']).nullable().optional(),
  })
  .optional();

/** A ficha completa do fundo (pacote pagina-fundo, decisão 4). */
const fundSheet = z
  .object({
    taxa_performance: performance,
    taxa_maxima_administracao: z.number().min(0).max(100).nullable().optional(),
    taxa_saida: z.number().min(0).max(100).nullable().optional(),
    classe_anbima: z
      .enum(ANBIMA_CLASSES, { message: 'Classe ANBIMA inválida' })
      .nullable()
      .optional(),
    publico_alvo: z
      .enum(TARGET_AUDIENCES, { message: 'Público-alvo inválido' })
      .nullable()
      .optional(),
    tributacao: z.enum(TAXATION_REGIMES, { message: 'Tributação inválida' }).nullable().optional(),
    agencia_rating: z
      .object({ cnpj: z.string().nullable(), nome: z.string().trim().max(200).nullable() })
      .nullable()
      .optional(),
    minimos: z.object({ aplicacao_inicial: money, movimentacao: money, saldo: money }).optional(),
    inicio: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD')
      .nullable()
      .optional(),
    observacoes: z.string().trim().max(4000).nullable().optional(),
  })
  .optional();

/** A ficha da subclasse: vazio = vale o do fundo. */
const classSheet = z
  .object({
    taxa_performance: performance,
    taxa_maxima_administracao: z.number().min(0).max(100).nullable().optional(),
    taxa_saida: z.number().min(0).max(100).nullable().optional(),
    publico_alvo: z
      .enum(TARGET_AUDIENCES, { message: 'Público-alvo inválido' })
      .nullable()
      .optional(),
    tributacao: z.enum(TAXATION_REGIMES, { message: 'Tributação inválida' }).nullable().optional(),
    prazos: termsBody,
    observacoes: z.string().trim().max(4000).nullable().optional(),
  })
  .optional();

const fundFields = {
  ficha: fundSheet,
  tipo_anbima: clearableText(10),
  gestora: provider,
  administrador: provider,
  custodiante: provider,
  auditor: provider,
  escriturador: provider,
  distribuidor: provider,
  /** O antigo sim/não, ainda aceito; a `listagem` manda quando vem. */
  listado: z.boolean().nullable().optional(),
  /** Onde é listado: bolsa (B3), balcão organizado (CETIP), balcão ou não listado. */
  listagem: z.enum(LISTING_VENUES, { message: 'Listagem inválida' }).nullable().optional(),
  /** O gestor do fundo, que é um usuário do sistema. */
  gestor_usuario_id: z.uuid('Informe um usuário válido').nullable().optional(),
  ticker: clearableText(12),
  condominio: z.enum(['aberto', 'fechado']).nullable().optional(),
  taxas: z.object({ gestao: fee, administracao: fee, custodia: fee }).optional(),
  prazos: z
    .object({
      aplicacao_cotizacao: days,
      aplicacao_liquidacao: days,
      resgate_cotizacao: days,
      resgate_liquidacao: days,
      contagem: z.enum(['uteis', 'corridos']).nullable().optional(),
    })
    .optional(),
};

export const createFundBodySchema = z.object({
  cnpj,
  nome: z.string().trim().min(2, 'Dê um nome ao fundo').max(200),
  ...fundFields,
  /** Cria junto a classe única (padrão). Fundo com senioridade: mande `false` e crie as subclasses. */
  classe_unica: z.boolean().default(true),
  vigente_desde: requiredDay.nullable().optional(),
  /** O fundo em estruturação (Oportunidades) de onde o fundo veio; ele passa a apontar para cá. */
  estruturacao_id: z.uuid('Informe um id de estruturação válido').optional(),
});
export type CreateFundBody = z.output<typeof createFundBodySchema>;

export const fundDraftQuerySchema = z.object({
  estruturacao: z.uuid('Informe um id de estruturação válido'),
});

/** Merge parcial: ausente não muda; `null` limpa. `confirmar` marca o grupo como conferido. */
export const updateFundBodySchema = z.object({
  nome: z.string().trim().min(2, 'Dê um nome ao fundo').max(200).optional(),
  ...fundFields,
  confirmar: z.array(z.enum(FUND_SOURCE_GROUPS)).max(FUND_SOURCE_GROUPS.length).default([]),
  vigente_desde: requiredDay.nullable().optional(),
});
export type UpdateFundBody = z.output<typeof updateFundBodySchema>;

export const classIdParamsSchema = z.object({ id: z.uuid('Informe um id de subclasse válido') });

const classFees = z.object({ gestao: fee, administracao: fee, custodia: fee }).optional();

export const createClassBodySchema = z.object({
  nome: z.string().trim().min(2, 'Dê um nome à subclasse').max(120),
  tipo: z.enum(CLASS_KINDS, { message: 'Tipo de subclasse inválido' }),
  isin: clearableText(12),
  taxas: classFees,
  vigente_desde: requiredDay.nullable().optional(),
});
export type CreateClassBody = z.output<typeof createClassBodySchema>;

export const updateClassBodySchema = z.object({
  nome: z.string().trim().min(2, 'Dê um nome à subclasse').max(120).optional(),
  isin: clearableText(12),
  taxas: classFees,
  ficha: classSheet,
});
export type UpdateClassBody = z.output<typeof updateClassBodySchema>;

export const endClassBodySchema = z.object({ encerrada_em: requiredDay });

export const classKindBodySchema = z.object({
  tipo: z.enum(CLASS_KINDS, { message: 'Tipo de subclasse inválido' }),
  motivo: z.string().trim().min(5, 'Diga o motivo (ao menos 5 letras)').max(1000),
});
export type ClassKindBody = z.output<typeof classKindBodySchema>;

/** O nome que uma fonte de arquivo dá ao fundo ou à subclasse. */
export const labelBodySchema = z.object({
  valor: z.string().trim().min(2, 'Informe o nome como a fonte escreve').max(200),
  fonte: z.enum(['xml_anbima', 'memoria_de_calculo', 'sistema_anterior'], {
    message: 'Escolha a fonte que usa esse nome',
  }),
});
export type LabelBody = z.output<typeof labelBodySchema>;

export const identifierIdParamsSchema = z.object({
  id: z.uuid('Informe um id de correspondência válido'),
});

/* ------------------------------------ contas ------------------------------------ */

export const accountParamsSchema = z.object({
  id: z.uuid('Informe um id de fundo válido'),
  contaId: z.uuid('Informe um id de conta válido'),
});

const accountFields = {
  classe_id: z.uuid('Informe um id de subclasse válido').nullable().optional(),
  rotulo: z.string().trim().min(2, 'Dê um rótulo à conta (a finalidade)').max(120),
  tipo: z.enum(ACCOUNT_KINDS, { message: 'Tipo de conta inválido' }),
  banco_codigo: z
    .string()
    .regex(/^\d{3}$/, 'O código do banco (COMPE) tem 3 dígitos')
    .nullable()
    .optional(),
  banco_nome: z.string().trim().max(120).nullable().optional(),
  agencia: z.string().trim().max(10).nullable().optional(),
  conta: z.string().trim().max(30).nullable().optional(),
  digito: z.string().trim().max(2).nullable().optional(),
  tipo_de_conta: z
    .enum(ACCOUNT_TYPES, { message: 'Tipo de conta bancária inválido' })
    .nullable()
    .optional(),
  moeda: z
    .string()
    .regex(/^[A-Z]{3}$/, 'A moeda tem 3 letras (BRL, USD)')
    .optional(),
  identificador: z.string().trim().max(60).nullable().optional(),
  principal: z.boolean().optional(),
  observacoes: z.string().trim().max(2000).nullable().optional(),
};

export const createAccountBodySchema = z.object(accountFields);
export type CreateAccountBody = z.output<typeof createAccountBodySchema>;

/** Merge parcial: ausente não muda; `null` limpa. */
export const updateAccountBodySchema = z.object({
  ...accountFields,
  rotulo: accountFields.rotulo.optional(),
  tipo: accountFields.tipo.optional(),
});
export type UpdateAccountBody = z.output<typeof updateAccountBodySchema>;

export const endAccountBodySchema = z.object({
  encerrada_em: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD'),
});
