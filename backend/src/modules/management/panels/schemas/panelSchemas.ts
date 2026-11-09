import { z } from 'zod';

export const panelIdParamsSchema = z.object({ id: z.uuid('Informe um painel válido') });

export const newPanelBodySchema = z.object({
  nome: z.string().trim().min(1, 'Dê um nome ao painel').max(120),
  descricao: z
    .string()
    .trim()
    .max(1000)
    .nullish()
    .transform((v) => v || null),
});
export type NewPanelBody = z.output<typeof newPanelBodySchema>;

export const panelPatchBodySchema = z.object({
  nome: z.string().trim().min(1, 'Dê um nome ao painel').max(120).optional(),
  descricao: z
    .string()
    .trim()
    .max(1000)
    .nullish()
    .transform((v) => (v === undefined ? undefined : v || null)),
  visibilidade: z
    .enum(['privado', 'compartilhado'], { message: 'Visibilidade inválida' })
    .optional(),
  cartoes: z
    .array(
      z.object({
        metrica: z.string().trim().min(1).max(60),
        parametros: z.record(z.string(), z.unknown()).default({}),
      }),
    )
    .max(24, 'No máximo 24 cartões')
    .optional(),
});
export type PanelPatchBody = z.output<typeof panelPatchBodySchema>;
