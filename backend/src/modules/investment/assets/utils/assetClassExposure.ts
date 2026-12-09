/**
 * Exposição por classe de ativo (catálogo de métricas: `exposicao_por_classe_ativo`): a soma do
 * valor das posições próprias, pela classe de ativo de topo do ativo (exceção do ativo, senão o
 * padrão da categoria). A participação intra-fundo fica fora, como no total de Operação ›
 * Ativos; a posição sem classe resolvida aparece como "Sem classe".
 */

export const NO_ASSET_CLASS = 'sem_classe';
const NO_ASSET_CLASS_NAME = 'Sem classe';

export interface AssetClassExposure {
  /** O id do nó da classe de ativo, ou `sem_classe`. */
  id: string;
  name: string;
  value: number;
  positions: number;
  pct: number;
}

export function exposureByAssetClass(
  positions: {
    assetClassId: string | null;
    assetClassName: string | null;
    marketValue: number;
    exposure: string;
  }[],
): AssetClassExposure[] {
  const groups = new Map<string, { name: string; value: number; positions: number }>();
  for (const p of positions) {
    if (p.exposure !== 'propria') continue;
    const id = p.assetClassId ?? NO_ASSET_CLASS;
    const group = groups.get(id) ?? {
      name: p.assetClassName ?? NO_ASSET_CLASS_NAME,
      value: 0,
      positions: 0,
    };
    group.value += p.marketValue;
    group.positions += 1;
    groups.set(id, group);
  }
  const total = [...groups.values()].reduce((s, g) => s + g.value, 0) || 1;
  return [...groups.entries()]
    .map(([id, g]) => ({ id, ...g, pct: (g.value / total) * 100 }))
    .sort((a, b) => b.value - a.value);
}
