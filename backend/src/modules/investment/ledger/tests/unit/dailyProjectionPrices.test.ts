import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  entries: vi.fn(),
  observations: vi.fn(),
  house: vi.fn(),
  listed: vi.fn(),
}));

vi.mock('../../repositories/ledgerRepository', () => ({ entriesOf: mocks.entries }));
vi.mock('../../repositories/valuationRepository', () => ({
  priceObservations: mocks.observations,
  houseFundInstruments: mocks.house,
  listedInstruments: mocks.listed,
}));

import { projectDailyPortfolio } from '../../services/dailyProjectionService';

const base = {
  date: '2026-09-23',
  holdings: new Map([['fii', { quantity: 100, cost: 1000 }]]),
  cash: 0,
  receivables: 0,
  payables: 0,
  quotas: 10,
  entryCount: 0,
};

const run = (xmlDayPrices?: Map<string, number>) =>
  projectDailyPortfolio({
    classId: 'c',
    base,
    knownAtBase: new Date('2026-09-23T20:00:00Z'),
    basePrices: new Map([['fii', { source: 'xml_anbima', date: '2026-09-23', price: 10 }]]),
    date: '2026-09-24',
    now: new Date('2026-09-24T20:00:00Z'),
    xmlDayPrices,
  });

describe('projeção diária: cotação de bolsa do XML', () => {
  beforeEach(() => {
    mocks.entries.mockResolvedValue([]);
    mocks.observations.mockResolvedValue([]);
    mocks.house.mockResolvedValue(new Set());
    mocks.listed.mockResolvedValue(new Set(['fii']));
  });

  it('avalia o FII pelo PU do XML do próprio dia', async () => {
    const result = await run(new Map([['fii', 12]]));
    expect(result.lines[0].price).toBe(12);
    expect(result.missingPrices).toHaveLength(0);
  });

  it('sem PU do dia, segue com a carteira anterior', async () => {
    const result = await run();
    expect(result.lines[0].price).toBe(10);
  });

  it('ativo que não é de bolsa ignora o PU do XML do dia', async () => {
    mocks.listed.mockResolvedValue(new Set());
    const result = await run(new Map([['fii', 12]]));
    expect(result.lines[0].price).toBe(10);
  });

  it('cota de fundo da casa não troca a memória pelo PU do administrador', async () => {
    mocks.house.mockResolvedValue(new Set(['fii']));
    const result = await run(new Map([['fii', 12]]));
    expect(result.lines[0].price).toBe(10);
  });
});
