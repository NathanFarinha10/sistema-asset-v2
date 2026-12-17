import { describe, expect, it } from 'vitest';

import { outsideNote } from '../../utils/documentStanding';

describe('o aviso do que ficou fora do Cadastro', () => {
  it('nada fora: sem aviso', () => {
    expect(outsideNote({ vencidos: 0, substituidos: 0, retirados: 0, comunicados: 0 })).toBeNull();
  });

  it('conta por motivo, no singular e no plural', () => {
    expect(outsideNote({ vencidos: 1, substituidos: 2, retirados: 0, comunicados: 0 })).toBe(
      '2 versões anteriores, 1 vencido'
    );
    expect(outsideNote({ vencidos: 0, substituidos: 1, retirados: 3, comunicados: 4 })).toBe(
      '4 comunicados, 1 versão anterior, 3 retirados'
    );
  });
});
