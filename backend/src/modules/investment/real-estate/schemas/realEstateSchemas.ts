import { z } from 'zod';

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
export const unblockBodySchema = z.object({ nota: optionalText(1000) });
export const noteBodySchema = z.object({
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
