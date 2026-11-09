import { z } from 'zod';

/** Respostas de `/management/panels`, validadas na borda. */

const summaryShape = {
  id: z.string(),
  nome: z.string(),
  descricao: z.string().nullable(),
  dono: z.object({ id: z.string(), nome: z.string() }),
  meu: z.boolean(),
  visibilidade: z.enum(['privado', 'compartilhado']),
  cartoes: z.number(),
  atualizado_em: z.string(),
  arquivado_em: z.string().nullable(),
};

export const panelListSchema = z.object({ paineis: z.array(z.object(summaryShape)) });
export type PanelSummary = z.infer<typeof panelListSchema>['paineis'][number];

export const cardParamsSchema = z.record(z.string(), z.unknown());

export const panelDetailSchema = z.object({
  painel: z.object({
    ...summaryShape,
    editavel: z.boolean(),
    copia_de: z.string().nullable(),
    lista_cartoes: z.array(
      z.object({ id: z.string(), metrica: z.string(), parametros: cardParamsSchema })
    ),
  }),
});
export type PanelDetail = z.infer<typeof panelDetailSchema>['painel'];

export const cardTypesSchema = z.object({
  tipos: z.array(
    z.object({ metrica: z.string(), nome: z.string(), definicao: z.string(), selo: z.string() })
  ),
});
export type CardType = z.infer<typeof cardTypesSchema>['tipos'][number];

export const panelIdSchema = z.object({ painel: z.object({ id: z.string() }) });

export interface CardDraft {
  key: number;
  metrica: string;
  parametros: Record<string, string>;
}
