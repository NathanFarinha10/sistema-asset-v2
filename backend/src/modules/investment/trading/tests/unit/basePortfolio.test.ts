import { describe, expect, it } from 'vitest';

import { toPretradePositions, type BaseLineInput } from '../../utils/basePortfolio';

const line = (over: Partial<BaseLineInput>): BaseLineInput => ({
  block: 'titprivado',
  description: 'CRI',
  issuerCnpj: '32402502000135',
  indexer: 'IAP',
  maturity: '2034-02-10',
  marketValue: 100,
  fields: {},
  ...over,
});

describe('carteira-base do pré-trade', () => {
  it('o bloco do XML diz o segmento, e o coupom vira taxa', () => {
    const { positions } = toPretradePositions([line({ fields: { coupom: '16.21' } })]);
    expect(positions[0]).toMatchObject({ segment: 'credito_privado', rate: 16.21 });
  });

  it('as linhas de caixa viram uma só', () => {
    const { positions } = toPretradePositions([
      line({ block: 'caixa', marketValue: 10 }),
      line({ block: 'caixa', marketValue: -3 }),
      line({ block: 'cotas', marketValue: 50 }),
    ]);
    expect(positions.filter((p) => p.segment === 'caixa')).toEqual([
      expect.objectContaining({ marketValue: 7 }),
    ]);
    expect(positions.find((p) => p.segment === 'fundos')?.marketValue).toBe(50);
  });

  it('bloco desconhecido é recusado, não cai num segmento qualquer', () => {
    const result = toPretradePositions([line({ block: 'swap' })]);
    expect(result.positions).toEqual([]);
    expect(result.unknownBlocks).toEqual(['swap']);
  });

  it('memória de cálculo sem coupom fica sem taxa', () => {
    expect(
      toPretradePositions([line({ fields: { nome_memoria: 'CRI X' } })]).positions[0].rate,
    ).toBeNull();
  });
});
