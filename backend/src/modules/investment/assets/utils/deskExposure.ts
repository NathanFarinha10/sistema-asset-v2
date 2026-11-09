/**
 * Exposição por mesa (catálogo de métricas: `exposicao_por_mesa`): a soma do valor das posições
 * próprias, pela mesa de cada posição. A participação intra-fundo fica fora, como no total de
 * Operação › Ativos; a posição sem mesa resolvida aparece como "Sem mesa".
 */

export const NO_DESK = 'sem_mesa';

export interface DeskExposure {
  slug: string;
  name: string;
  value: number;
  positions: number;
  pct: number;
}

export function exposureByDesk(
  positions: {
    deskSlug: string | null;
    deskName: string | null;
    marketValue: number;
    exposure: string;
  }[],
): DeskExposure[] {
  const groups = new Map<string, { name: string; value: number; positions: number }>();
  for (const p of positions) {
    if (p.exposure !== 'propria') continue;
    const slug = p.deskSlug ?? NO_DESK;
    const group = groups.get(slug) ?? { name: p.deskName ?? 'Sem mesa', value: 0, positions: 0 };
    group.value += p.marketValue;
    group.positions += 1;
    groups.set(slug, group);
  }
  const total = [...groups.values()].reduce((s, g) => s + g.value, 0) || 1;
  return [...groups.entries()]
    .map(([slug, g]) => ({ slug, ...g, pct: (g.value / total) * 100 }))
    .sort((a, b) => b.value - a.value);
}
