import { describe, expect, it } from 'vitest';

import type { Curve } from '../../schemas/market.schemas';
import { curveGeometry, nearestVertex } from '../../utils/curveChart';

const curve: Curve = {
  data: '2026-11-06',
  vertices: [
    { dias_uteis: 252, anos: 1, prefixada: 14.18, real: 6.35, implicita: 7.37 },
    { dias_uteis: 2520, anos: 10, prefixada: 15.11, real: 7.68, implicita: 6.9 },
    { dias_uteis: 8316, anos: 33, prefixada: null, real: 7.36, implicita: null },
  ],
};
const frame = { width: 600, height: 300, left: 40, right: 20, top: 10, bottom: 30 };

describe('gráfico da curva', () => {
  it('o eixo cobre as taxas do horizonte com folga redonda', () => {
    const g = curveGeometry([curve], 10, frame);
    expect(g.yMin).toBeLessThanOrEqual(6.35);
    expect(g.yMax).toBeGreaterThanOrEqual(15.11);
    expect(g.xTicks).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('a linha só passa pelos vértices com taxa e dentro do horizonte', () => {
    const g = curveGeometry([curve], 10, frame);
    expect(g.path(curve, 'prefixada').split(' ')).toHaveLength(2);
    expect(curveGeometry([curve], 35, frame).path(curve, 'real').split(' ')).toHaveLength(3);
    expect(g.path(null, 'real')).toBe('');
  });

  it('o tooltip pega o vértice mais perto do prazo', () => {
    expect(nearestVertex(curve, 8, 10)?.anos).toBe(10);
    expect(nearestVertex(curve, 2, 10)?.anos).toBe(1);
    expect(nearestVertex(null, 2, 10)).toBeNull();
  });
});
