import { z } from 'zod';

export const reminderIdParamsSchema = z.object({
  id: z.uuid('Informe um id de lembrete válido'),
});

/** O que a pessoa faz com o lembrete: ler, dispensar (não volta) ou adiar até um dia. */
export const reminderActionBodySchema = z.discriminatedUnion('acao', [
  z.object({ acao: z.literal('ler') }),
  z.object({ acao: z.literal('dispensar') }),
  z.object({
    acao: z.literal('adiar'),
    /** O dia em que o aviso volta; sem ele, volta no próximo dia útil. */
    ate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD')
      .nullable()
      .optional(),
  }),
]);
export type ReminderActionBody = z.output<typeof reminderActionBodySchema>;
