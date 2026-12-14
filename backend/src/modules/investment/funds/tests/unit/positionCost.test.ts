import { describe, expect, it } from 'vitest';

import { costOfLines, type CostHistory, type CostLine } from '../../utils/linesCost';
import {
  positionCost,
  summarizeCosts,
  type PositionCostInput,
  type CostStep,
} from '../../utils/positionCost';

const lot = (quantity: number, unitPrice: number, purchasePrice: number | null = null) => ({
  quantity,
  unitPrice,
  purchasePrice,
});

const base = (over: Partial<PositionCostInput> = {}): PositionCostInput => ({
  currentQuantity: 100,
  currentValue: 1_200,
  short: false,
  baselineDate: '2026-09-01',
  baselineLots: [lot(100, 10)],
  steps: [],
  ...over,
});

const buy = (date: string, quantity: number, unitPrice: number | null): CostStep => ({
  type: 'movimentacao',
  date,
  kind: 'compra',
  quantity,
  unitPrice,
});
const sell = (date: string, quantity: number, unitPrice: number | null): CostStep => ({
  type: 'movimentacao',
  date,
  kind: 'venda',
  quantity,
  unitPrice,
});

describe('custo médio histórico da posição', () => {
  it('sem nenhuma decisão, o custo é o da primeira carteira em que o ativo aparece', () => {
    const r = positionCost(base());
    expect(r).toMatchObject({
      status: 'calculado',
      averageCost: 10,
      totalCost: 1_000,
      accumulatedResult: 200,
      basis: 'primeira_carteira',
      since: '2026-09-01',
    });
    expect(r.accumulatedReturnPct).toBeCloseTo(20);
  });

  it('o PU de compra do arquivo vale mais que o PU do primeiro dia', () => {
    const r = positionCost(base({ baselineLots: [lot(100, 10, 8)] }));
    expect(r).toMatchObject({ status: 'calculado', totalCost: 800, basis: 'pu_de_compra' });
    expect(r.accumulatedResult).toBe(400);
  });

  it('em lotes, o PU de compra só vale se todos os lotes o trazem', () => {
    const r = positionCost(base({ baselineLots: [lot(50, 10, 8), lot(50, 10)] }));
    expect(r).toMatchObject({ basis: 'primeira_carteira', totalCost: 1_000 });
  });

  it('a compra confirmada soma quantidade e custo (custo médio ponderado)', () => {
    const r = positionCost(
      base({ currentQuantity: 150, currentValue: 2_000, steps: [buy('2026-10-01', 50, 12)] }),
    );
    expect(r).toMatchObject({ status: 'calculado', totalCost: 1_600 });
    expect(r.averageCost).toBeCloseTo(1_600 / 150);
    expect(r.accumulatedResult).toBeCloseTo(400);
  });

  it('a venda tira quantidade ao custo médio, sem mexer nele', () => {
    const r = positionCost(
      base({ currentQuantity: 60, currentValue: 720, steps: [sell('2026-10-01', 40, 15)] }),
    );
    expect(r).toMatchObject({ status: 'calculado', averageCost: 10, totalCost: 600 });
    expect(r.accumulatedResult).toBe(120);
  });

  it('compra e venda no mesmo ativo seguem a ordem das datas', () => {
    const r = positionCost(
      base({
        currentQuantity: 100,
        currentValue: 1_500,
        steps: [sell('2026-10-05', 50, 14), buy('2026-10-01', 50, 20)],
      }),
    );
    // 100 a 10 + 50 a 20 = 2.000 / 150 = 13,33; vende 50 ao custo médio: sobram 100 a 13,33.
    expect(r.averageCost).toBeCloseTo(2_000 / 150);
    expect(r.totalCost).toBeCloseTo((2_000 / 150) * 100);
  });

  it('decisão do dia do ponto de partida não conta de novo', () => {
    const r = positionCost(base({ steps: [buy('2026-09-01', 30, 99), sell('2026-08-20', 5, 1)] }));
    expect(r).toMatchObject({ status: 'calculado', totalCost: 1_000, basis: 'primeira_carteira' });
  });

  it('o ativo que entrou no dia do ponto de partida custa o preço da compra', () => {
    const r = positionCost(base({ steps: [buy('2026-09-01', 100, 9)] }));
    expect(r).toMatchObject({ status: 'calculado', totalCost: 900, basis: 'movimentacao' });
  });

  it('compra do primeiro dia sem preço cai no PU da carteira, sem inventar', () => {
    const r = positionCost(base({ steps: [buy('2026-09-01', 100, null)] }));
    expect(r).toMatchObject({ status: 'calculado', totalCost: 1_000, basis: 'primeira_carteira' });
  });

  it('grupamento e desdobramento mudam a quantidade e deixam o custo total', () => {
    const split = positionCost(
      base({
        currentQuantity: 200,
        currentValue: 1_200,
        steps: [
          {
            type: 'evento',
            date: '2026-10-01',
            kind: 'desdobramento',
            quantityBefore: 100,
            quantityAfter: 200,
          },
        ],
      }),
    );
    expect(split).toMatchObject({ status: 'calculado', totalCost: 1_000, averageCost: 5 });
    const reverse = positionCost(
      base({
        currentQuantity: 10,
        currentValue: 1_200,
        steps: [
          {
            type: 'evento',
            date: '2026-10-01',
            kind: 'grupamento',
            quantityBefore: 100,
            quantityAfter: 10,
          },
        ],
      }),
    );
    expect(reverse).toMatchObject({ totalCost: 1_000, averageCost: 100 });
  });

  it('a bonificação cria quantidade sem custo: o custo médio cai', () => {
    const r = positionCost(
      base({
        currentQuantity: 110,
        currentValue: 1_320,
        steps: [
          {
            type: 'evento',
            date: '2026-10-01',
            kind: 'bonificacao',
            quantityBefore: 100,
            quantityAfter: 110,
          },
        ],
      }),
    );
    expect(r).toMatchObject({ totalCost: 1_000 });
    expect(r.averageCost).toBeCloseTo(1_000 / 110);
  });

  it('amortização e vencimento tiram quantidade ao custo médio', () => {
    const r = positionCost(
      base({
        currentQuantity: 80,
        currentValue: 960,
        steps: [
          {
            type: 'evento',
            date: '2026-10-01',
            kind: 'amortizacao',
            quantityBefore: 100,
            quantityAfter: 80,
          },
        ],
      }),
    );
    expect(r).toMatchObject({ averageCost: 10, totalCost: 800 });
    expect(r.accumulatedResult).toBe(160);
  });

  it('evento "outro" não diz o que fez com o custo: sem custo', () => {
    const r = positionCost(
      base({
        currentQuantity: 90,
        steps: [
          {
            type: 'evento',
            date: '2026-10-01',
            kind: 'outro',
            quantityBefore: 100,
            quantityAfter: 90,
          },
        ],
      }),
    );
    expect(r).toMatchObject({
      status: 'evento_sem_custo',
      averageCost: null,
      accumulatedResult: null,
    });
  });

  it('quantidade que o histórico não explica fica sem custo, nunca é deduzida', () => {
    const r = positionCost(base({ currentQuantity: 130, currentValue: 1_560 }));
    expect(r).toMatchObject({
      status: 'quantidade_nao_explicada',
      totalCost: null,
      accumulatedResult: null,
      accumulatedReturnPct: null,
    });
  });

  it('compra sem preço, depois do primeiro dia, deixa a posição sem custo', () => {
    const r = positionCost(base({ currentQuantity: 150, steps: [buy('2026-10-01', 50, null)] }));
    expect(r.status).toBe('preco_ausente');
  });

  it('sem carteira anterior com o ativo, sem histórico', () => {
    expect(positionCost(base({ baselineDate: null, baselineLots: [] })).status).toBe(
      'sem_historico',
    );
  });

  it('lote sem quantidade no ponto de partida: sem histórico', () => {
    const r = positionCost(
      base({ baselineLots: [{ quantity: null, unitPrice: 10, purchasePrice: null }] }),
    );
    expect(r.status).toBe('sem_historico');
  });

  it('ponto de partida sem PU: preço ausente', () => {
    const r = positionCost(
      base({ baselineLots: [{ quantity: 100, unitPrice: null, purchasePrice: null }] }),
    );
    expect(r.status).toBe('preco_ausente');
  });

  it('posição vendida e linha sem quantidade não têm custo', () => {
    expect(positionCost(base({ short: true })).status).toBe('posicao_vendida');
    expect(positionCost(base({ currentQuantity: null })).status).toBe('nao_se_aplica');
  });

  it('custo zero (bonificação pura): resultado em reais, sem percentual', () => {
    const r = positionCost(base({ baselineLots: [lot(100, 0)], currentValue: 500 }));
    expect(r).toMatchObject({ status: 'calculado', totalCost: 0, accumulatedResult: 500 });
    expect(r.accumulatedReturnPct).toBeNull();
  });

  it('prejuízo contábil vem negativo', () => {
    const r = positionCost(base({ currentValue: 900 }));
    expect(r.accumulatedResult).toBe(-100);
    expect(r.accumulatedReturnPct).toBeCloseTo(-10);
  });
});

describe('resultado acumulado total', () => {
  const ok = (result: number) => positionCost(base({ currentValue: 1_000 + result }));

  it('soma só as posições com custo e diz a cobertura', () => {
    const s = summarizeCosts([
      ok(200),
      ok(-50),
      positionCost(base({ currentQuantity: 999 })),
      positionCost(base({ currentQuantity: null })),
    ]);
    expect(s).toEqual({ total: 150, withCost: 2, applicable: 3, complete: false });
  });

  it('completo quando toda posição aplicável tem custo', () => {
    expect(summarizeCosts([ok(10), ok(20)])).toMatchObject({ total: 30, complete: true });
  });
});

describe('custo das linhas da carteira', () => {
  const line = (over: Partial<CostLine>): CostLine => ({
    order: 1,
    block: 'acoes',
    instrumentId: 'i1',
    issuerCnpj: null,
    quantity: 100,
    marketValue: 1_200,
    operation: 'C',
    ...over,
  });
  const empty: CostHistory = { anchors: [], baselines: [], movements: [], events: [] };
  const first = (over = {}) => ({
    date: '2026-09-01',
    instrumentId: 'i1',
    issuerCnpj: null,
    quantity: 100,
    unitPrice: 10,
    purchasePrice: null,
    ...over,
  });

  it('calcula por ativo e separa as situações', () => {
    const costs = costOfLines(
      [
        line({ order: 1 }),
        line({ order: 2, block: 'caixa', instrumentId: null, quantity: null, marketValue: 5 }),
        line({ order: 3, instrumentId: null }),
        line({ order: 4, instrumentId: 'i9' }),
      ],
      { ...empty, baselines: [first()] },
    );
    expect(costs.get(1)).toMatchObject({ status: 'calculado', accumulatedResult: 200 });
    expect(costs.get(2)?.status).toBe('nao_se_aplica');
    expect(costs.get(3)?.status).toBe('sem_instrumento');
    expect(costs.get(4)?.status).toBe('sem_historico');
  });

  it('ativo em dois lotes: o custo médio é um só e o custo da linha é proporcional', () => {
    const costs = costOfLines(
      [
        line({ order: 1, quantity: 60, marketValue: 720 }),
        line({ order: 2, quantity: 40, marketValue: 480 }),
      ],
      { ...empty, baselines: [first({ quantity: 100 })] },
    );
    expect(costs.get(1)).toMatchObject({ averageCost: 10, totalCost: 600, accumulatedResult: 120 });
    expect(costs.get(2)).toMatchObject({ averageCost: 10, totalCost: 400, accumulatedResult: 80 });
  });

  it('a cota de fundo sem instrumento gravado se acha pelo CNPJ na carteira antiga', () => {
    const costs = costOfLines(
      [line({ block: 'cotas', issuerCnpj: '11222333000144', instrumentId: 'q1' })],
      { ...empty, baselines: [first({ instrumentId: null, issuerCnpj: '11222333000144' })] },
    );
    expect(costs.get(1)).toMatchObject({ status: 'calculado', totalCost: 1_000 });
  });

  it('usa a primeira carteira entre as que trazem o ativo e aplica as decisões dele', () => {
    const costs = costOfLines([line({ quantity: 60, marketValue: 720 })], {
      anchors: [],
      baselines: [first({ date: '2026-10-10', quantity: 90 }), first()],
      movements: [
        { instrumentId: 'i1', date: '2026-10-01', kind: 'venda', quantity: 40, unitPrice: 15 },
        { instrumentId: 'outro', date: '2026-10-01', kind: 'venda', quantity: 1, unitPrice: 1 },
      ],
      events: [],
    });
    expect(costs.get(1)).toMatchObject({
      status: 'calculado',
      totalCost: 600,
      since: '2026-09-01',
    });
  });

  it('posição vendida fica sem custo', () => {
    const costs = costOfLines([line({ operation: 'V' })], { ...empty, baselines: [first()] });
    expect(costs.get(1)?.status).toBe('posicao_vendida');
  });

  it('o preço médio informado vale no lugar do histórico e dá custo ao ativo sem histórico', () => {
    const history: CostHistory = {
      ...empty,
      anchors: [{ instrumentId: 'i1', date: '2026-01-02', quantity: 100, averagePrice: 7 }],
    };
    const costs = costOfLines([line({ quantity: 100, marketValue: 1_200 })], history);
    expect(costs.get(1)).toMatchObject({
      status: 'calculado',
      averageCost: 7,
      totalCost: 700,
      accumulatedResult: 500,
      basis: 'preco_medio_informado',
      since: '2026-01-02',
    });
  });

  it('com dois preços médios informados, vale o de data-base mais recente (e o último lançado no dia)', () => {
    const history: CostHistory = {
      ...empty,
      baselines: [first()],
      anchors: [
        { instrumentId: 'i1', date: '2026-02-01', quantity: 100, averagePrice: 5 },
        { instrumentId: 'i1', date: '2026-03-01', quantity: 100, averagePrice: 8 },
        { instrumentId: 'i1', date: '2026-03-01', quantity: 100, averagePrice: 9 },
        { instrumentId: 'outro', date: '2026-04-01', quantity: 100, averagePrice: 1 },
      ],
    };
    const costs = costOfLines([line({})], history);
    expect(costs.get(1)).toMatchObject({ averageCost: 9, since: '2026-03-01' });
  });
});

describe('preço médio informado pelo analista', () => {
  const anchor = { date: '2026-06-01', quantity: 100, averagePrice: 10 };
  const withAnchor = (over: Partial<PositionCostInput> = {}) =>
    base({ baselineDate: null, baselineLots: [], anchor, ...over });

  it('é o ponto de partida: quantidade informada × preço médio', () => {
    const r = positionCost(withAnchor());
    expect(r).toMatchObject({
      status: 'calculado',
      averageCost: 10,
      totalCost: 1_000,
      accumulatedResult: 200,
      basis: 'preco_medio_informado',
      since: '2026-06-01',
    });
  });

  it('vale mais que o histórico da carteira e que o PU de compra do arquivo', () => {
    const r = positionCost(
      withAnchor({ baselineDate: '2026-01-05', baselineLots: [lot(100, 2, 1)] }),
    );
    expect(r).toMatchObject({ totalCost: 1_000, basis: 'preco_medio_informado' });
  });

  it('a compra depois da data-base soma ao custo médio ponderado', () => {
    const r = positionCost(
      withAnchor({
        currentQuantity: 150,
        currentValue: 2_000,
        steps: [buy('2026-07-10', 50, 16)],
      }),
    );
    expect(r).toMatchObject({ totalCost: 1_800, basis: 'preco_medio_informado' });
    expect(r.averageCost).toBeCloseTo(12);
    expect(r.accumulatedResult).toBe(200);
  });

  it('a venda depois da data-base tira quantidade ao custo médio', () => {
    const r = positionCost(
      withAnchor({ currentQuantity: 60, currentValue: 900, steps: [sell('2026-07-10', 40, 15)] }),
    );
    expect(r).toMatchObject({ totalCost: 600, averageCost: 10 });
    expect(r.accumulatedResult).toBe(300);
  });

  it('o que foi decidido até a data-base já está no número informado e não se aplica de novo', () => {
    const r = positionCost(
      withAnchor({
        steps: [buy('2026-05-01', 30, 99), sell('2026-06-01', 10, 99), buy('2026-04-01', 5, 99)],
      }),
    );
    expect(r).toMatchObject({ status: 'calculado', totalCost: 1_000 });
  });

  it('um evento depois da data-base segue a mecânica: bonificação mantém o custo total', () => {
    const r = positionCost(
      withAnchor({
        currentQuantity: 110,
        steps: [
          {
            type: 'evento',
            date: '2026-08-01',
            kind: 'bonificacao',
            quantityBefore: 100,
            quantityAfter: 110,
          },
        ],
      }),
    );
    expect(r).toMatchObject({ status: 'calculado', totalCost: 1_000 });
    expect(r.averageCost).toBeCloseTo(1_000 / 110);
  });

  it('se a quantidade de hoje não bate, não deduz: fica sem custo', () => {
    const r = positionCost(withAnchor({ currentQuantity: 130 }));
    expect(r).toMatchObject({ status: 'quantidade_nao_explicada', averageCost: null });
    expect(r.accumulatedResult).toBeNull();
  });

  it('compra depois da data-base sem preço deixa a posição sem custo', () => {
    const r = positionCost(
      withAnchor({ currentQuantity: 150, steps: [buy('2026-07-10', 50, null)] }),
    );
    expect(r.status).toBe('preco_ausente');
  });

  it('posição vendida e quantidade zero seguem sem custo, com ou sem preço médio informado', () => {
    expect(positionCost(withAnchor({ short: true })).status).toBe('posicao_vendida');
    expect(positionCost(withAnchor({ currentQuantity: 0 })).status).toBe('nao_se_aplica');
  });
});
