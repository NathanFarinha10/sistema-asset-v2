import { describe, expect, it } from 'vitest';

import { asOfFromDates, asOfWhere } from './query';

const NOW = new Date('2026-11-04T13:00:00.000Z');

describe('leitura bitemporal no banco', () => {
  it('sem data na URL, é agora nas duas dimensões', () => {
    expect(asOfFromDates(undefined, undefined, NOW)).toEqual({ validAt: NOW, knownAt: NOW });
  });

  it('a data de referência e a de conhecimento valem o dia inteiro', () => {
    expect(asOfFromDates('2026-09-30', '2026-10-15', NOW)).toEqual({
      validAt: new Date('2026-09-30T23:59:59.999Z'),
      knownAt: new Date('2026-10-15T23:59:59.999Z'),
    });
  });

  it('o filtro usa intervalos semiabertos e fim nulo como aberto', () => {
    const asOf = { validAt: new Date('2026-09-30'), knownAt: NOW };
    expect(asOfWhere(asOf)).toEqual({
      validFrom: { lte: asOf.validAt },
      knownFrom: { lte: NOW },
      AND: [
        { OR: [{ validTo: null }, { validTo: { gt: asOf.validAt } }] },
        { OR: [{ knownTo: null }, { knownTo: { gt: NOW } }] },
      ],
    });
  });
});
