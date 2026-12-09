import type { AssetClassEvolution } from '../schemas/assets.schemas';

/**
 * Prepara a série da exposição por classe de ativo para o gráfico de área empilhada: as classes
 * da maior (na base) para a menor, pelo valor mais recente, e um ponto por mês com o valor de
 * cada classe. Só arruma o que a API entrega; não calcula.
 */
export function classEvolutionChart(evolution: AssetClassEvolution) {
  const names = new Map<string, string>();
  const latest = new Map<string, number>();
  for (const point of evolution.pontos) {
    for (const c of point.classes_ativo) {
      names.set(c.classe_ativo, c.nome);
      latest.set(c.classe_ativo, 0);
    }
  }
  const last = evolution.pontos[evolution.pontos.length - 1];
  for (const c of last?.classes_ativo ?? []) latest.set(c.classe_ativo, c.valor);
  const series = [...names.entries()]
    .map(([key, label]) => ({ key, label, latest: latest.get(key) ?? 0 }))
    .sort((a, b) => b.latest - a.latest)
    .map(({ key, label }) => ({ key, label }));
  const points = evolution.pontos.map((point) => ({
    data: point.data,
    values: Object.fromEntries(point.classes_ativo.map((c) => [c.classe_ativo, c.valor])),
  }));
  return { series, points };
}
