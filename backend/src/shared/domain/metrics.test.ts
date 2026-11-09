import { describe, expect, it } from 'vitest';

import { METRICS, metric } from './metrics';

describe('catálogo de métricas', () => {
  it('cada métrica tem nome, fórmula, unidade, fonte, dono e motor', () => {
    for (const m of METRICS) {
      expect(m.name && m.formula && m.unit && m.source && m.owner && m.engine).toBeTruthy();
      expect(m.screens.length).toBeGreaterThan(0);
    }
  });

  it('um id por métrica', () => {
    expect(new Set(METRICS.map((m) => m.id)).size).toBe(METRICS.length);
  });

  it('número fora do catálogo não entra na tela', () => {
    expect(metric('aum_bruto').name).toBe('AUM bruto');
    expect(() => metric('aum_liquido')).toThrow(/fora do catálogo/);
  });
});
