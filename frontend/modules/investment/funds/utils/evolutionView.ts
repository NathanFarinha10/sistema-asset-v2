import type { AumEvolution, Bucket } from '../schemas/house.schemas';

/**
 * Prepara a evolução do AUM (que a API entrega pronta) para os gráficos e para a leitura de
 * concentração. Só arruma o que veio; não calcula AUM.
 */

export const OTHER_MANAGERS_KEY = 'outras';

/** A série do AUM total, um ponto por mês, para o gráfico de área. */
export function totalPoints(evolution: AumEvolution): { data: string; value: number }[] {
  return evolution.pontos.flatMap((p) => (p.aum === null ? [] : [{ data: p.data, value: p.aum }]));
}

/**
 * A série por gestora para a área empilhada: as `max` maiores (pelo AUM na última data) e o resto
 * somado em "Outras gestoras", para a legenda caber na ordem fixa de cores.
 */
export function managerChart(evolution: AumEvolution, max = 7) {
  const ranked = evolution.gestoras;
  const shown = ranked.length > max ? ranked.slice(0, max) : ranked;
  const hidden = ranked.length > max ? ranked.slice(max) : [];
  const shownKeys = new Set(shown.map((g) => g.chave));
  const series = shown.map((g) => ({ key: g.chave, label: g.nome }));
  if (hidden.length > 0) series.push({ key: OTHER_MANAGERS_KEY, label: 'Outras gestoras' });
  const points = evolution.pontos.map((p) => {
    const values: Record<string, number> = {};
    let others = 0;
    for (const [key, value] of Object.entries(p.por_gestora)) {
      if (shownKeys.has(key)) values[key] = value;
      else others += value;
    }
    if (hidden.length > 0) values[OTHER_MANAGERS_KEY] = others;
    return { data: p.data, values };
  });
  return { series, points };
}

/** A maior gestora e a soma das três maiores, em % do AUM Total (os baldes vêm da API). */
export function managerConcentration(buckets: Bucket[]) {
  const sorted = [...buckets].sort((a, b) => b.pct - a.pct);
  return {
    largest: sorted[0] ? { name: sorted[0].nome, pct: sorted[0].pct } : null,
    topThreePct: sorted.slice(0, 3).reduce((sum, b) => sum + b.pct, 0),
    count: sorted.length,
  };
}
