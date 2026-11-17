import { z } from 'zod';

import { formatPercent } from '@/shared/utils/format';

import type { Projection } from '../schemas/product.schemas';

/**
 * Novos Produtos na tela (funções puras): o estado da URL, os rótulos e os marcos anuais. A tela
 * só escolhe e formata o que o motor devolveu; não refaz conta (ADR 0008).
 */

export const PRODUCT_TABS = [
  { id: 'resultado', label: 'Resultado' },
  { id: 'premissas', label: 'Premissas' },
  { id: 'versoes', label: 'Versões' },
] as const;
export type ProductTab = (typeof PRODUCT_TABS)[number]['id'];

export interface ProductsState {
  simulationId: string | null;
  tab: ProductTab;
  archived: boolean;
}

const tabSchema = z.enum(PRODUCT_TABS.map((t) => t.id) as [ProductTab, ...ProductTab[]]);

export function parseProductsState(params: Pick<URLSearchParams, 'get'>): ProductsState {
  const id = z.uuid().safeParse(params.get('simulacao'));
  const tab = tabSchema.safeParse(params.get('aba'));
  return {
    simulationId: id.success ? id.data : null,
    tab: tab.success ? tab.data : 'resultado',
    archived: params.get('arquivadas') === 'true',
  };
}

export function withProductsState(
  current: URLSearchParams,
  change: Partial<ProductsState>
): URLSearchParams {
  const next = new URLSearchParams(current);
  if (change.simulationId !== undefined) {
    if (change.simulationId) next.set('simulacao', change.simulationId);
    else next.delete('simulacao');
    next.delete('aba');
  }
  if (change.tab !== undefined) {
    if (change.tab === 'resultado') next.delete('aba');
    else next.set('aba', change.tab);
  }
  if (change.archived !== undefined) {
    if (change.archived) next.set('arquivadas', 'true');
    else next.delete('arquivadas');
  }
  return next;
}

export const CLASS_KIND_LABELS: Record<string, string> = {
  senior: 'Sênior',
  mezanino: 'Mezanino',
  subordinada: 'Subordinada',
  unica: 'Classe única',
};

export const YIELD_LABELS: Record<string, string> = {
  cdi_mais: 'CDI +',
  ipca_mais: 'IPCA +',
  pre: 'Prefixado',
};

export const DRE_LINES: { key: string; label: string; strong?: boolean }[] = [
  { key: 'receita_ativos', label: 'Receita dos ativos' },
  { key: 'receita_caixa', label: 'Receita do caixa' },
  { key: 'valorizacao', label: 'Valorização' },
  { key: 'perdas', label: 'Perdas' },
  { key: 'margem_financeira', label: 'Margem financeira', strong: true },
  { key: 'despesa_administracao', label: 'Administração' },
  { key: 'despesa_gestao', label: 'Gestão' },
  { key: 'despesa_custodia', label: 'Custódia' },
  { key: 'despesa_auditoria', label: 'Auditoria' },
  { key: 'despesa_outras', label: 'Outras despesas' },
  { key: 'despesa_estruturacao', label: 'Estruturação' },
  { key: 'despesa_performance', label: 'Performance' },
  { key: 'resultado', label: 'Resultado líquido', strong: true },
  { key: 'distribuicoes', label: 'Distribuições' },
];

/** Os meses de fim de cada ano do horizonte (12, 24…) e o último, para a evolução. */
export function yearlyMilestones(projection: Projection): Projection['meses'] {
  const months = projection.meses;
  const picked = months.filter((m) => m.mes % 12 === 0);
  const last = months[months.length - 1];
  if (last && !picked.includes(last)) picked.push(last);
  return months.length > 0 && months[0].mes !== 12 ? [months[0], ...picked] : picked;
}

/** Fração em % com 2 casas ("17,03%"); a.a. quando pedido. */
export const pct = (value: number, annual = false) =>
  `${formatPercent(value, 2)}${annual ? ' a.a.' : ''}`;
