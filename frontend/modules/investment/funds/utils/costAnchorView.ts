import { parseDecimalInput } from '@/shared/utils/decimalInput';

import type {
  CostAnchorAsset,
  CostAnchorRecord,
  CostBasis,
  NewCostAnchor,
} from '../schemas/funds.schemas';

import { COST_STATUS_REASONS } from './dayPortfolioCost';

/**
 * Carteira › Preço Médio: como a tela escreve o que o motor `positionCost` devolveu e como valida o
 * que o analista digita. A conta do custo é do motor (ADR 0008); aqui só se lê o resultado.
 */

/** De onde saiu o custo, na linguagem de quem sobe a carteira. */
export const COST_BASIS_LABELS: Record<CostBasis, string> = {
  preco_medio_informado: 'Preço médio informado',
  pu_de_compra: 'PU de compra do arquivo',
  primeira_carteira: 'Primeira carteira com o ativo',
  movimentacao: 'Compra confirmada',
};

/** A origem do custo do ativo, ou o traço quando não há custo. */
export function costOrigin(asset: Pick<CostAnchorAsset, 'custo_situacao' | 'custo_base'>): string {
  if (asset.custo_situacao !== 'calculado' || asset.custo_base === null) return '—';
  return COST_BASIS_LABELS[asset.custo_base];
}

/** Por que o ativo está sem custo; nulo quando tem. */
export function costGap(asset: Pick<CostAnchorAsset, 'custo_situacao'>): string | null {
  return asset.custo_situacao === 'calculado' ? null : COST_STATUS_REASONS[asset.custo_situacao];
}

/** Os ativos que já têm um preço médio informado vigente (o que foi anulado não conta). */
export function instrumentsWithAnchor(records: readonly CostAnchorRecord[]): Set<string> {
  return new Set(records.filter((r) => r.situacao === 'vigente').map((r) => r.instrumento_id));
}

export interface AnchorDraft {
  classId: string | null;
  instrumentId: string;
  description: string;
  date: string;
  quantity: string;
  price: string;
  reason: string;
  /** Hoje, em ISO: a data-base não pode ser futura. */
  today: string;
}

/**
 * Valida o que foi digitado e monta o corpo da API. O erro sai com a mensagem que a pessoa lê no
 * próprio modal (nunca o prefixo técnico).
 */
export function buildAnchorBody(draft: AnchorDraft): NewCostAnchor {
  if (draft.classId === null) throw new Error('A carteira não tem subclasse: não há onde guardar.');
  if (!draft.date) throw new Error('Informe a data-base.');
  if (draft.date > draft.today) throw new Error('A data-base não pode ser futura.');
  const quantity = parseDecimalInput(draft.quantity);
  if (!(quantity > 0)) throw new Error('Informe a quantidade (maior que zero).');
  const price = parseDecimalInput(draft.price);
  if (!(price > 0)) throw new Error('Informe o preço médio (maior que zero).');
  const reason = draft.reason.trim();
  if (reason.length < 3) throw new Error('Diga de onde vem o preço médio.');
  return {
    classe_id: draft.classId,
    instrumento_id: draft.instrumentId,
    descricao: draft.description,
    data_base: draft.date,
    quantidade: quantity,
    preco_medio: price,
    motivo: reason,
  };
}
