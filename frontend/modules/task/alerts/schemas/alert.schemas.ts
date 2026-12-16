import { z } from 'zod';

/** Respostas de `/task/alerts`, validadas na borda. */

export const alertSchema = z.object({
  id: z.string(),
  tipo: z.enum(['tarefa', 'evento', 'aprovacao', 'lembrete']),
  motivo: z.string(),
  gravidade: z.enum(['alta', 'media', 'baixa']),
  titulo: z.string(),
  detalhe: z.string(),
  /** A tela onde se resolve. */
  link: z.string(),
  prazo: z.string().nullable(),
  em: z.string(),
  /** Só no lembrete de tarefa: o id da regra, para adiar, dispensar e marcar como lido. */
  lembrete: z.string().optional(),
  /** Só no lembrete: a pessoa já leu o aviso (guardado no servidor, vale em qualquer navegador). */
  lido: z.boolean().optional(),
});
export type Alert = z.infer<typeof alertSchema>;

export const alertsResponseSchema = z.object({
  total: z.number().int(),
  alertas: z.array(alertSchema),
});

/** O que o navegador guarda: os ids de alerta já lidos. */
export const readIdsSchema = z.array(z.string());
