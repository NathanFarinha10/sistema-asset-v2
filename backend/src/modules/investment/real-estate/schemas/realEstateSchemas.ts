import { z } from 'zod';

import {
  DEBT_SITUATIONS,
  LAWSUIT_KINDS,
  LAWSUIT_ROLES,
  LAWSUIT_STATUSES,
  MANUAL_STATES,
  NOTE_KINDS,
  PERIODICITIES,
} from '../types/realEstate.types';
import { MAX_INSTALLMENTS } from '../utils/realEstateFinance';
import { LEDGER_KINDS } from '../utils/realEstateLedger';

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');
const text = (max: number) => z.string().trim().min(1).max(max);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => v || null);

export const overviewQuerySchema = z.object({
  data: isoDay.optional(),
  conhecido: isoDay.optional(),
});
export type OverviewQuery = z.output<typeof overviewQuerySchema>;

export const propertyParamsSchema = z.object({ id: z.uuid('Informe um imóvel válido') });
export const proposalParamsSchema = z.object({ proposalId: z.uuid('Informe uma proposta válida') });
export const eventParamsSchema = z.object({ eventId: z.uuid('Informe um fato válido') });

export const createProposalBodySchema = z.object({
  cliente: text(200),
  corretor: optionalText(200),
  valor: z.number().positive('O valor tem de ser maior que zero').max(1e12),
  forma_pagamento: optionalText(120),
  entrada: z
    .number()
    .min(0)
    .max(1e12)
    .nullish()
    .transform((v) => v ?? null),
  parcelas: z
    .number()
    .int()
    .min(0)
    .max(1000)
    .nullish()
    .transform((v) => v ?? null),
  validade: isoDay.nullish().transform((v) => v ?? null),
  nota: optionalText(2000),
});
export type CreateProposalBody = z.output<typeof createProposalBodySchema>;

export const advanceProposalBodySchema = z.object({
  etapa: z.enum(['em_analise', 'aprovada', 'contrato_assinado']),
  nota: optionalText(2000),
});
export type AdvanceProposalBody = z.output<typeof advanceProposalBodySchema>;

export const recuseProposalBodySchema = z.object({ motivo: text(1000) });

export const saleBodySchema = z.object({
  proposta_id: z
    .uuid()
    .nullish()
    .transform((v) => v ?? null),
  data: isoDay.nullish().transform((v) => v ?? null),
  preco: z
    .number()
    .min(0)
    .max(1e12)
    .nullish()
    .transform((v) => v ?? null),
  comprador: optionalText(200),
  nota: optionalText(2000),
  motivo: text(1000),
});
export type SaleBody = z.output<typeof saleBodySchema>;

export const blockBodySchema = z.object({ justificativa: text(1000) });
/** Definir o status à mão: um dos que se escolhem, com a justificativa. */
export const statusBodySchema = z.object({
  estado: z.enum(MANUAL_STATES),
  justificativa: text(1000),
});
export type StatusBody = z.output<typeof statusBodySchema>;
export const unblockBodySchema = z.object({ nota: optionalText(1000) });
export const noteBodySchema = z.object({
  tipo: z.enum(NOTE_KINDS).default('outro'),
  texto: text(4000),
  data: isoDay.nullish().transform((v) => v ?? null),
});
export const reverseBodySchema = z.object({ motivo: text(1000) });

/** Um lançamento realizado: o valor é positivo e o tipo diz se entra ou sai. */
export const ledgerBodySchema = z.object({
  tipo: z.enum(LEDGER_KINDS),
  categoria: optionalText(80),
  descricao: text(300),
  valor: z.number().positive('O valor tem de ser maior que zero').max(1e12),
  data: isoDay,
  nota: optionalText(2000),
});
export type LedgerBody = z.output<typeof ledgerBodySchema>;

const money = z.number().min(0, 'O valor não pode ser negativo').max(1e12);
const nullableMoney = money.nullish().transform((v) => v ?? null);

/** A locação em vigor: início, quem aluga, quanto e até quando está combinado. */
export const leaseBodySchema = z.object({
  inicio: isoDay,
  inquilino: optionalText(200),
  aluguel: nullableMoney,
  fim_previsto: isoDay.nullish().transform((v) => v ?? null),
  nota: optionalText(2000),
});
export type LeaseBody = z.output<typeof leaseBodySchema>;

export const endLeaseBodySchema = z.object({ data: isoDay, nota: optionalText(2000) });
export type EndLeaseBody = z.output<typeof endLeaseBodySchema>;

/**
 * As premissas financeiras: cada campo ausente fica como está; o que se informa vale por cima.
 * Para desfazer um valor, estorna-se o fato que o pôs.
 */
export const premisesBodySchema = z
  .object({
    data_aquisicao: isoDay,
    valor_aquisicao: money,
    valor_contabil: money,
    valor_mercado: money,
    preco_pedido: money,
    comissao_pct: z.number().min(0).max(100),
    valor_liquido_fundo: money,
    data_estoque: isoDay,
    data_desligamento: isoDay,
    retomado: z.boolean(),
  })
  .partial()
  .extend({ nota: optionalText(2000) });
export type PremisesBody = z.output<typeof premisesBodySchema>;

export const recurringBodySchema = z.object({
  descricao: text(200),
  valor: z.number().positive('O valor tem de ser maior que zero').max(1e12),
  periodicidade: z.enum(PERIODICITIES),
  pago_pelo_fundo: z.boolean().default(true),
});
export type RecurringBody = z.output<typeof recurringBodySchema>;

export const debtBodySchema = z.object({
  descricao: text(200),
  valor: z.number().positive('O valor tem de ser maior que zero').max(1e12),
  situacao: z.enum(DEBT_SITUATIONS).default('em_aberto'),
  vencimento: isoDay.nullish().transform((v) => v ?? null),
});
export type DebtBody = z.output<typeof debtBodySchema>;

export const debtParamsSchema = z.object({
  id: z.uuid('Informe um imóvel válido'),
  debtId: z.uuid('Informe um débito válido'),
});
export const debtSituationBodySchema = z.object({ situacao: z.enum(DEBT_SITUATIONS) });

/** Parcelas de mesmo valor, de uma vez só: a primeira no vencimento e as demais pelo intervalo. */
export const installmentBodySchema = z.object({
  vencimento: isoDay,
  valor: z.number().positive('O valor tem de ser maior que zero').max(1e12),
  quantidade: z.number().int().min(1).max(MAX_INSTALLMENTS).default(1),
  periodicidade: z.enum(PERIODICITIES).default('mensal'),
  descricao: optionalText(200),
});
export type InstallmentBody = z.output<typeof installmentBodySchema>;

export const lawsuitBodySchema = z.object({
  tipo: z.enum(LAWSUIT_KINDS),
  descricao: text(300),
  papel: z.enum(LAWSUIT_ROLES).default('autor'),
  situacao: z.enum(LAWSUIT_STATUSES).default('em_andamento'),
  numero: optionalText(60),
  vara: optionalText(200),
  valor_da_causa: nullableMoney,
  distribuicao: isoDay.nullish().transform((v) => v ?? null),
});
export type LawsuitBody = z.output<typeof lawsuitBodySchema>;

export const lawsuitParamsSchema = z.object({
  id: z.uuid('Informe um imóvel válido'),
  lawsuitId: z.uuid('Informe uma demanda válida'),
});
export const lawsuitStatusBodySchema = z.object({ situacao: z.enum(LAWSUIT_STATUSES) });
