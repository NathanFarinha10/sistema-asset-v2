import { describe, expect, it } from 'vitest';

import { cleanParams, defaultParams, move } from '../../utils/cards';

describe('cartões do painel', () => {
  it('cartão novo nasce com o primeiro valor de cada lista e a gestora em branco', () => {
    expect(defaultParams('aum_variacao')).toEqual({ comparacao: 'dias_30' });
    expect(defaultParams('acumulado_indice')).toEqual({ serie: 'IPCA', periodo: 'doze_meses' });
    expect(defaultParams('curva_ettj')).toEqual({});
  });

  it('a gestora "todas" não vai para a API', () => {
    expect(cleanParams({ gestora: '', comparacao: 'meses_12' })).toEqual({
      comparacao: 'meses_12',
    });
  });

  it('mover para cima e para baixo, sem sair da lista', () => {
    expect(move(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
    expect(move(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'b', 'c']);
  });
});
