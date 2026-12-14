/**
 * O parecer do gestor (15/12/2026): um documento livre, assinado só pelo gestor. Pode nascer de um
 * pedido (de uma boleta ou de uma operação da esteira) ou ser redigido direto. Assinado ou
 * cancelado, não muda.
 */

export const OPINION_STATUSES = ['solicitado', 'assinado', 'cancelado'] as const;
export type OpinionStatus = (typeof OPINION_STATUSES)[number];

export const OPINION_STATUS_LABELS: Record<OpinionStatus, string> = {
  solicitado: 'Aguardando o gestor',
  assinado: 'Assinado',
  cancelado: 'Cancelado',
};

/** O título quando quem pede não dá um: o que o parecer comenta. */
export function defaultOpinionTitle(origin: {
  boleta?: string | null;
  operation?: string | null;
}): string {
  if (origin.boleta) return `Parecer do gestor: ${origin.boleta}`;
  if (origin.operation) return `Parecer do gestor: ${origin.operation}`;
  return 'Parecer do gestor';
}
