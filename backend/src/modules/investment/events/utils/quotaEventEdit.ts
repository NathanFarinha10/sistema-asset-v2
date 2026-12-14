import type { EventDraft, QuotaEventKind } from '@shared/domain/quotaEvents';

/** O que se pode mudar num evento de cota: a data, o valor ou o fator. O tipo não muda. */
export interface QuotaEventPatch {
  date?: string;
  amount?: number;
  perQuota?: number;
  factor?: number;
}

/**
 * O evento como fica depois da edição, antes da conferência. Campo ausente não muda. No evento de
 * valor, informar o total ou o valor por cota troca os dois: o que não veio é recalculado pela
 * quantidade de cotas do dia, para o total e o valor por cota nunca se contradizerem.
 */
export function mergeEventEdit(
  current: {
    date: string;
    kind: QuotaEventKind;
    amount: number | null;
    perQuota: number | null;
    factor: number | null;
  },
  patch: QuotaEventPatch,
): EventDraft {
  const date = patch.date ?? current.date;
  if (current.kind === 'grupamento') {
    return {
      date,
      kind: current.kind,
      amount: null,
      perQuota: null,
      factor: patch.factor ?? current.factor,
    };
  }
  const changedValue = patch.amount !== undefined || patch.perQuota !== undefined;
  return {
    date,
    kind: current.kind,
    amount: changedValue ? (patch.amount ?? null) : current.amount,
    perQuota: changedValue ? (patch.perQuota ?? null) : current.perQuota,
    factor: null,
  };
}
