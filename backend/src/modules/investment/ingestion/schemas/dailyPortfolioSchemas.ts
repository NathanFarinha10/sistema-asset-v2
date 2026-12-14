import { z } from 'zod';

import { POSITION_EVENT_KINDS } from '@shared/domain/positionEvents';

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
 * A decisão do analista sobre uma variação de quantidade que a leitura do XML sugeriu:
 * `movimentacao` (foi mesmo compra ou venda: entra no histórico do fundo) ou `evento` (foi outra
 * coisa, e o analista diz qual: vencimento, amortização, bonificação, grupamento, desdobramento ou
 * outro, com os detalhes de cada um). Com `boleta_id`, a movimentação cumpre aquela boleta; com
 * `registrar_boleta`, o sistema registra a boleta que faltava.
 */
export const movementDecision = z
  .object({
    chave: z.string().trim().min(1).max(300),
    decisao: z.enum(['movimentacao', 'evento']),
    boleta_id: z.uuid().optional(),
    registrar_boleta: z.boolean().optional(),
    /** O preço da operação, quando o analista o corrige (senão vale o preço do dia). */
    preco: value.nonnegative().nullable().optional(),
    /** Qual evento foi (obrigatório quando `decisao` é `evento`). */
    evento: z.enum(POSITION_EVENT_KINDS).optional(),
    /** Grupamento e desdobramento: o fator (cotas que viram uma, ou nascem de uma). */
    fator: z.number().positive().max(1e9).optional(),
    /** Vencimento e amortização: o valor recebido. */
    valor: value.nonnegative().nullable().optional(),
    nota: z.string().trim().max(2000).optional(),
  })
  .refine((item) => item.decisao !== 'evento' || item.evento !== undefined, {
    message: 'Escolha qual foi o evento.',
    path: ['evento'],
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
