import { z } from 'zod';

export const dailyContextSchema = z.object({ classe: z.uuid(), data: z.iso.date() });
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
  z.object({ tipo: z.literal('incluir'), instrumento: z.uuid(), motivo: reason }),
  z.object({
    tipo: z.literal('saldo'),
    campo: z.enum(['valorreceber', 'valorpagar', 'quantidade']),
    valor: value.nonnegative(),
    motivo: reason,
  }),
]);

export const dailySubmissionSchema = z.object({
  ajustes: z.array(portfolioAdjustment).max(250),
  motivo: reason,
  versao: z.string().regex(/^[0-9a-f]{64}$/),
});

export const dailyReasonSchema = z.object({ motivo: reason });

export type DailySubmission = z.infer<typeof dailySubmissionSchema>;
