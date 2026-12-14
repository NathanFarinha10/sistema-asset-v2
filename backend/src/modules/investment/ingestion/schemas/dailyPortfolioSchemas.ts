import { z } from 'zod';

export const dailyContextSchema = z.object({ classe: z.uuid(), data: z.iso.date() });
/** Enviar o XML: `modo=manual` carrega as posições de um XML de qualquer data para a data escolhida. */
export const dailyXmlQuerySchema = z.object({
  classe: z.uuid(),
  data: z.iso.date(),
  modo: z.enum(['xml', 'manual']).default('xml'),
  data_xml: z.iso.date().optional(),
});
export const dailyClassQuerySchema = z.object({ classe: z.uuid() });
export const dailyReviewParams = z.object({ id: z.uuid() });
const reason = z.string().trim().min(1, 'Informe o motivo do ajuste.').max(2000);
const value = z.number().min(-1e15).max(1e15);

export const portfolioAdjustment = z.discriminatedUnion('tipo', [
  z.object({
    tipo: z.literal('linha'),
    ordem: z.number().int().positive(),
    valor: value,
    quantidade: value.nullable(),
    preco: value.nullable(),
    motivo: reason,
  }),
  z.object({ tipo: z.literal('retirar'), ordem: z.number().int().positive(), motivo: reason }),
  /** Ativo do cadastro que não está no XML (carteira manual). */
  z.object({
    tipo: z.literal('novo'),
    instrumento: z.uuid(),
    quantidade: value,
    preco: value,
    valor: value,
    motivo: reason,
  }),
  z.object({
    tipo: z.literal('saldo'),
    campo: z.enum(['valorreceber', 'valorpagar', 'quantidade']),
    valor: value.nonnegative(),
    motivo: reason,
  }),
]);

/**
 * A decisão do analista sobre uma movimentação sugerida pela leitura do XML: `movimentacao` (foi
 * mesmo compra ou venda: entra no histórico do fundo) ou `ajuste` (foi outra coisa: vencimento,
 * amortização, correção). Com `boleta_id`, a movimentação cumpre aquela boleta; com
 * `registrar_boleta`, o sistema registra a boleta que faltava.
 */
export const movementDecision = z.object({
  chave: z.string().trim().min(1).max(300),
  decisao: z.enum(['movimentacao', 'ajuste']),
  boleta_id: z.uuid().optional(),
  registrar_boleta: z.boolean().optional(),
  /** O preço da operação, quando o analista o corrige (senão vale o preço do dia). */
  preco: value.nonnegative().nullable().optional(),
  nota: z.string().trim().max(2000).optional(),
});

export const dailySubmissionSchema = z.object({
  ajustes: z.array(portfolioAdjustment).max(250),
  movimentacoes: z.array(movementDecision).max(500).default([]),
  /** A justificativa geral da publicação; cada ajuste já leva o seu motivo. */
  motivo: reason.optional(),
  versao: z.string().regex(/^[0-9a-f]{64}$/),
});

export const dailyReasonSchema = z.object({ motivo: reason });

export type DailySubmission = z.infer<typeof dailySubmissionSchema>;
export type MovementDecision = z.infer<typeof movementDecision>;
