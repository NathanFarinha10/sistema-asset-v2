import { describe, expect, it } from 'vitest';

import { matchWithPortfolio } from '../../utils/portfolioMatch';

/** Portado de `tests/cci-cruzamento.test.ts` do sistema anterior (pacote gestao-de-ccis). */
const contract = (code: string, ifCode: string | null = null, balance = 1000) => ({
  id: `id-${code}`,
  code,
  ifCode,
  balance,
});
const position = (
  code: string | null,
  description = 'CRI qualquer',
  value = 900,
  fund = 'FIDC HIGH',
) => ({
  code,
  isin: null,
  description,
  value,
  fund,
});

describe('cruzamento entre os fatos da servicer e a carteira do administrador', () => {
  it('o código interno da servicer não casa com o CETIP da carteira, e é isso que a tela precisa dizer', () => {
    // A servicer numera "CCI-HB-503176"; o XML traz "22G0893940".
    expect(matchWithPortfolio([contract('CCI-HB-503176')], [position('22G0893940')])).toEqual([]);
  });

  it('o mesmo código nas duas bases é a mesma exposição, contada duas vezes', () => {
    const [match] = matchWithPortfolio(
      [contract('22G0893940', null, 2_800_000)],
      [position('22G0893940', 'CRI YES', 4_713_059)],
    );
    expect(match.code).toBe('22G0893940');
    expect(match.fund).toBe('FIDC HIGH');
    expect(match.servicerBalance).toBe(2_800_000);
    expect(match.portfolioValue).toBe(4_713_059);
  });

  it('casa pelo código IF quando o da servicer não bate', () => {
    const matches = matchWithPortfolio(
      [contract('CCI-HB-503176', '22E01056901')],
      [position('22E01056901')],
    );
    expect(matches).toHaveLength(1);
    expect(matches[0].matchedBy).toBe('22E01056901');
  });

  it('pontuação e caixa não impedem o encontro', () => {
    expect(matchWithPortfolio([contract('22g-089.3940')], [position('22G0893940')])).toHaveLength(
      1,
    );
  });

  it('identificador curto não casa por acidente', () => {
    // "CRI" na descrição de meia carteira casaria com qualquer coisa.
    expect(matchWithPortfolio([contract('CRI')], [position(null, 'CRI')])).toEqual([]);
  });

  it('uma CCI casa uma vez, mesmo com os dois códigos batendo', () => {
    expect(
      matchWithPortfolio([contract('22G0893940', '22G0893940')], [position('22G0893940')]),
    ).toHaveLength(1);
  });

  it('a descrição da posição também serve de chave', () => {
    // Há XML que repete o código na descrição e deixa `codativo` vazio.
    expect(
      matchWithPortfolio([contract('22G0893940')], [position(null, '22G0893940')]),
    ).toHaveLength(1);
  });
});
