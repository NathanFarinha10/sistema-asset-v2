import { z } from 'zod';

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const fundEventSchema = z.object({
  id: z.string(),
  data: isoDay,
  titulo: z.string(),
  categoria: z.string(),
  categoria_nome: z.string(),
  fundo_id: z.string(),
  fundo: z.string(),
  classe: z.string().nullable(),
  /** Ocorrência pendente da agenda que já venceu antes de `de`; vem com data anterior. */
  atrasado: z.boolean(),
});
export type FundEvent = z.infer<typeof fundEventSchema>;

export const assetEventSchema = z.object({
  chave: z.string(),
  data: isoDay,
  tipo: z.string(),
  tipo_nome: z.string(),
  instrumento_id: z.string().nullable(),
  ativo: z.string(),
  fundos: z.array(z.string()),
  valor_na_carteira: z.number().nullable(),
  valor_por_unidade: z.number().nullable(),
});
export type AssetEvent = z.infer<typeof assetEventSchema>;

/** Resposta de `/investment/closing/upcoming`, validada na borda. */
export const upcomingResponseSchema = z.object({
  eventos: z.object({
    de: isoDay,
    ate: isoDay,
    fundos: z.array(fundEventSchema),
    ativos: z.array(assetEventSchema),
  }),
});
export type UpcomingEvents = z.infer<typeof upcomingResponseSchema>['eventos'];

/** Horizontes oferecidos na tela, em dias. */
export const HORIZON_DAYS = [7, 30, 90] as const;
export type HorizonDays = (typeof HORIZON_DAYS)[number];
export const DEFAULT_HORIZON: HorizonDays = 30;
