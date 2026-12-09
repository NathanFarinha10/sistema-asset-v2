import { describe, expect, it } from 'vitest';

import { byValueDesc } from '../../utils/dayPortfolioView';

describe('ordem da posição do dia', () => {
  it('põe o maior valor primeiro, sem mexer na lista original', () => {
    const rows = [
      { id: 'a', valor: 10 },
      { id: 'b', valor: 300 },
      { id: 'c', valor: 25 },
    ];
    expect(byValueDesc(rows).map((r) => r.id)).toEqual(['b', 'c', 'a']);
    expect(rows.map((r) => r.id)).toEqual(['a', 'b', 'c']);
  });

  it('valor igual mantém a ordem do arquivo', () => {
    const rows = [
      { id: 'x', valor: 5 },
      { id: 'y', valor: 5 },
    ];
    expect(byValueDesc(rows).map((r) => r.id)).toEqual(['x', 'y']);
  });
});
