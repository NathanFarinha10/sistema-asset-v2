import { describe, expect, it } from 'vitest';

import { lineExposure, resolveHeaderClass, type FundClassRef } from '../../utils/anbima/classes';

const BRAVE = '66940344000199';
const braveClasses: FundClassRef[] = [{ classId: 'c-brave', isins: ['BR0SKGCTF003'] }];

describe('classe do header (pacote, regras 1 e 2; decisão 2)', () => {
  it('ISIN real casa com a classe do cadastro', () => {
    expect(
      resolveHeaderClass(
        { fundCnpj: BRAVE, positionDate: '2026-07-09', headerIsin: 'BR0SKGCTF003' },
        braveClasses,
      ),
    ).toEqual({ status: 'casada', classId: 'c-brave', via: 'isin' });
  });

  it('BRAVE com BR0000000000 de 29/05 a 08/07/2026 é a classe BR0SKGCTF003, pela decisão', () => {
    for (const positionDate of ['2026-05-29', '2026-07-08']) {
      expect(
        resolveHeaderClass(
          { fundCnpj: BRAVE, positionDate, headerIsin: 'BR0000000000' },
          braveClasses,
        ),
      ).toMatchObject({ status: 'casada', classId: 'c-brave', via: 'decisao' });
    }
  });

  it('ISIN de preenchimento fora de uma decisão não escolhe classe: vira pendência', () => {
    expect(
      resolveHeaderClass(
        { fundCnpj: BRAVE, positionDate: '2026-07-09', headerIsin: 'BR0000000000' },
        braveClasses,
      ),
    ).toEqual({ status: 'pendente', reason: 'isin_de_preenchimento', headerIsin: 'BR0000000000' });
  });

  it('ISIN real sem classe no cadastro vira pendência, não classe nova', () => {
    expect(
      resolveHeaderClass(
        { fundCnpj: BRAVE, positionDate: '2026-09-01', headerIsin: 'BR0ZZZCTF009' },
        braveClasses,
      ),
    ).toMatchObject({ status: 'pendente', reason: 'isin_sem_classe' });
  });

  it('header sem ISIN vira pendência', () => {
    expect(
      resolveHeaderClass(
        { fundCnpj: BRAVE, positionDate: '2026-09-01', headerIsin: null },
        braveClasses,
      ),
    ).toMatchObject({ status: 'pendente', reason: 'sem_isin' });
  });
});

describe('participação intra-fundo (decisão 1; Armadilha 2)', () => {
  const fiiHigh = ['BR0E33CTF018', 'BR0E33CTF067'];

  it('a linha da MZ com o ISIN da SUB é participação, fora da exposição', () => {
    expect(
      lineExposure({ block: 'titprivado', isin: 'BR0E33CTF018' }, ['BR0E33CTF067'], fiiHigh),
    ).toBe('participacao_intra_fundo');
  });

  it('o ISIN da própria classe, um papel de fora e o caixa são exposição própria', () => {
    expect(lineExposure({ block: 'acoes', isin: 'BR0E33CTF067' }, ['BR0E33CTF067'], fiiHigh)).toBe(
      'propria',
    );
    expect(
      lineExposure({ block: 'titprivado', isin: 'BRIMWLCRICW3' }, ['BR0E33CTF067'], fiiHigh),
    ).toBe('propria');
    expect(lineExposure({ block: 'caixa', isin: 'BRISIN' }, ['BR0E33CTF067'], fiiHigh)).toBe(
      'propria',
    );
  });

  it('ISIN de preenchimento nunca vira participação', () => {
    expect(lineExposure({ block: 'titprivado', isin: 'BR0000000000' }, [], fiiHigh)).toBe(
      'propria',
    );
  });
});
