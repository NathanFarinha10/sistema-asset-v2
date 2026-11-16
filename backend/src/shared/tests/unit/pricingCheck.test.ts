import { describe, expect, it } from 'vitest';

import {
  checkPrice,
  choosePrices,
  PRICING_POLICY,
  type PriceObservation,
} from '../../domain/pricing';

const obs = (date: string, source: string, price: number): PriceObservation => ({
  instrumentId: 'a',
  date,
  source,
  price,
  ref: null,
});
const instrument = { instrumentId: 'a', houseFund: false };

describe('preço manual na hierarquia', () => {
  it('no mesmo dia, o manual vence o XML e a memória, também no fundo da casa', () => {
    const list = [obs('2026-11-13', 'xml_anbima', 10), obs('2026-11-13', 'manual', 11)];
    expect(choosePrices(list, [instrument], '2026-11-13').get('a')?.source).toBe('manual');
    const house = { instrumentId: 'a', houseFund: true };
    expect(
      choosePrices(
        [...list, obs('2026-11-13', 'memoria_de_calculo', 12)],
        [house],
        '2026-11-13',
      ).get('a')?.source,
    ).toBe('manual');
  });

  it('um preço de fonte mais recente vence o manual de um dia anterior', () => {
    const list = [obs('2026-11-12', 'manual', 11), obs('2026-11-13', 'xml_anbima', 10)];
    expect(choosePrices(list, [instrument], '2026-11-13').get('a')?.price).toBe(10);
  });
});

describe('checkPrice', () => {
  it('sem observação: sem preço', () => {
    expect(checkPrice([], instrument, '2026-11-13')).toEqual({
      chosen: null,
      previous: null,
      changePct: null,
      flags: ['sem_preco'],
    });
  });

  it('a variação contra o preço anterior marca acima do limite da política', () => {
    const ok = checkPrice(
      [obs('2026-11-12', 'xml_anbima', 100), obs('2026-11-13', 'xml_anbima', 104)],
      instrument,
      '2026-11-13',
    );
    expect(ok.changePct).toBeCloseTo(4);
    expect(ok.flags).toEqual([]);
    const jump = checkPrice(
      [obs('2026-11-12', 'xml_anbima', 100), obs('2026-11-13', 'xml_anbima', 94)],
      instrument,
      '2026-11-13',
    );
    expect(jump.flags).toEqual(['fora_do_padrao']);
    expect(PRICING_POLICY.jumpPct).toBe(5);
  });

  it('o anterior é de outra data, e o preço antigo e o manual são marcados', () => {
    const r = checkPrice(
      [
        obs('2026-11-01', 'xml_anbima', 50),
        obs('2026-11-02', 'xml_anbima', 50),
        obs('2026-11-02', 'manual', 51),
      ],
      instrument,
      '2026-11-13',
    );
    expect(r.chosen).toMatchObject({ source: 'manual', price: 51, ageDays: 11 });
    expect(r.previous?.date).toBe('2026-11-01');
    expect(r.flags).toEqual(['antigo', 'manual']);
  });
});
