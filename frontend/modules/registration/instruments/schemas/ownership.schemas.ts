import { z } from 'zod';

/**
 * O quadro societário do instrumento (`GET /registration/instruments/:id/ownership`): quem o
 * detém e quanto, o que ele detém (a cadeia para baixo) e o histórico das trocas.
 */

const holderSchema = z.object({
  instrumento_id: z.string().nullable(),
  nome: z.string().nullable(),
  categoria: z.string().nullable(),
  percentual: z.number().nullable(),
});
export type OwnershipHolder = z.infer<typeof holderSchema>;

export interface HoldingNode {
  instrumento_id: string;
  nome: string | null;
  categoria: string | null;
  percentual: number | null;
  percentual_efetivo: number | null;
  detem: HoldingNode[];
}

const holdingNodeSchema: z.ZodType<HoldingNode> = z.lazy(() =>
  z.object({
    instrumento_id: z.string(),
    nome: z.string().nullable(),
    categoria: z.string().nullable(),
    percentual: z.number().nullable(),
    percentual_efetivo: z.number().nullable(),
    detem: z.array(holdingNodeSchema),
  })
);

export const ownershipResponseSchema = z.object({
  quadro: z.object({
    socios: z.array(holderSchema),
    soma: z.number(),
    sem_percentual: z.number(),
    falta_para_100: z.number().nullable(),
    vigente_desde: z.string().nullable(),
    fonte: z.string().nullable(),
    observacao: z.string().nullable(),
  }),
  detem: z.array(holdingNodeSchema),
  historico: z.array(
    z.object({
      id: z.string(),
      vigente_desde: z.string().nullable(),
      vigente_ate: z.string().nullable(),
      conhecido_desde: z.string(),
      fonte: z.string(),
      observacao: z.string().nullable(),
      registrado_por: z.string().nullable(),
      socios: z.number(),
    })
  ),
});
export type InstrumentOwnership = z.infer<typeof ownershipResponseSchema>;

/** O que a tela manda ao trocar o quadro. */
export interface OwnershipPayload {
  socios: { instrumento_id: string | null; nome: string | null; percentual: number | null }[];
  vigente_desde: string | null;
  motivo: string | null;
}
