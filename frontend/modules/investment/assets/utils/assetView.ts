import type { EvolutionPoint } from '../schemas/assets.schemas';

/** As abas do ativo que já têm conteúdo (a aba sem conteúdo não aparece). */
export const ASSET_TABS = ['panorama', 'carteira', 'governanca', 'cadastro'] as const;
export type AssetTab = (typeof ASSET_TABS)[number];
export const isAssetTab = (tab: string): tab is AssetTab =>
  (ASSET_TABS as readonly string[]).includes(tab);

/** Na página do ativo, a Carteira são as "Posições" (o ativo não tem carteira, tem posições). */
export const ASSET_TAB_LABELS: Partial<Record<AssetTab, string>> = {
  carteira: 'Posições',
};

/** As sub-abas da Governança do ativo: o que vem a vencer e o que já aconteceu. */
export const ASSET_SUB_TABS = { governanca: ['agenda', 'historico'] } as const;
export const ASSET_SUB_TAB_LABELS: Record<string, string> = {
  agenda: 'Agenda',
  historico: 'Histórico',
};
export const assetSubTabs = (tab: string): readonly string[] =>
  (ASSET_SUB_TABS as Record<string, readonly string[]>)[tab] ?? [];
export const defaultAssetSubTab = (tab: string): string | undefined => assetSubTabs(tab)[0];
export const isAssetSubTab = (tab: string, sub: string | undefined): boolean =>
  sub !== undefined && assetSubTabs(tab).includes(sub);

export const SOURCE_LABELS: Record<string, string> = {
  xml_anbima: 'XML do administrador',
  memoria_de_calculo: 'Memória de cálculo',
};

/**
 * Do mais novo para o mais antigo, para a tabela de variação abrir no mês mais recente. A série
 * vem em ordem crescente (o gráfico lê assim).
 */
export const newestFirst = (points: EvolutionPoint[]): EvolutionPoint[] => [...points].reverse();

/** Quanto a posição mudou entre o primeiro e o último ponto da série, em valor e em fração. */
export function totalChange(
  points: EvolutionPoint[]
): { value: number; pct: number | null } | null {
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last || first === last) return null;
  const value = last.valor - first.valor;
  return { value, pct: first.valor !== 0 ? value / Math.abs(first.valor) : null };
}
