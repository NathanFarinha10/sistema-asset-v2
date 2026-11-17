import { describe, expect, it } from 'vitest';

import type { Projection } from '../../schemas/product.schemas';
import { parseProductsState, withProductsState, yearlyMilestones } from '../../utils/productView';

const ID = '9fe77f32-0df9-41e5-8778-8ee71c7d23aa';

describe('estado de Novos Produtos na URL', () => {
  it('abre sem simulação, na aba Resultado; valor inválido é ignorado', () => {
    expect(parseProductsState(new URLSearchParams())).toEqual({
      simulationId: null,
      tab: 'resultado',
      archived: false,
    });
    expect(parseProductsState(new URLSearchParams('simulacao=x&aba=y')).simulationId).toBeNull();
  });

  it('trocar de simulação volta para o resultado; o padrão não vai para a URL', () => {
    const onTab = withProductsState(new URLSearchParams(`simulacao=${ID}`), { tab: 'versoes' });
    expect(parseProductsState(onTab)).toMatchObject({ simulationId: ID, tab: 'versoes' });
    expect(withProductsState(onTab, { simulationId: null }).toString()).toBe('');
  });
});

describe('marcos da evolução', () => {
  const month = (mes: number) => ({
    mes,
    data: '2026-08-01',
    captacao: 0,
    resultado: 0,
    distribuicoes: 0,
    pl: mes,
    subordinacao_pct: 0,
    indice_fundo: 100,
    indice_comparacao: 100,
    classes: [],
  });
  const projection = (n: number) =>
    ({ meses: Array.from({ length: n }, (_, i) => month(i + 1)) }) as unknown as Projection;

  it('o mês 1, o fim de cada ano e o último mês', () => {
    expect(yearlyMilestones(projection(48)).map((m) => m.mes)).toEqual([1, 12, 24, 36, 48]);
    expect(yearlyMilestones(projection(30)).map((m) => m.mes)).toEqual([1, 12, 24, 30]);
  });
});
