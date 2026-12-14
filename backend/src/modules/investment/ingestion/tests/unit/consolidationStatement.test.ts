import { describe, expect, it } from 'vitest';

import {
  buildConsolidationStatement,
  CONSOLIDATION_STATEMENT_VERSION,
  type StatementHeader,
  type StatementLine,
  type StatementSide,
} from '../../utils/consolidationStatement';

const header = (over: Partial<StatementHeader> = {}): StatementHeader => ({
  netAssets: 1_000_000,
  quotaValue: 2,
  quotas: 500_000,
  assets: 1_000_000,
  receivables: 0,
  payables: 0,
  toIssue: 0,
  toRedeem: 0,
  ...over,
});
const line = (over: Partial<StatementLine> & { key: string }): StatementLine => ({
  name: over.key,
  block: 'titprivado',
  instrumentId: over.key,
  quantity: 100,
  price: 1000,
  value: 100_000,
  ...over,
});

const yesterday: StatementSide = {
  date: '2026-11-11',
  header: header({
    netAssets: 1_000_000,
    quotaValue: 2,
    quotas: 500_000,
    assets: 1_000_000,
  }),
  lines: [
    line({ key: 'cri-a', quantity: 100, price: 5000, value: 500_000 }),
    line({ key: 'fii-b', block: 'cotas', quantity: 1000, price: 400, value: 400_000 }),
    line({ key: 'cdb-c', quantity: 10, price: 5000, value: 50_000 }),
    line({
      key: 'caixa',
      block: 'caixa',
      instrumentId: null,
      quantity: null,
      price: null,
      value: 50_000,
    }),
  ],
};

const today: StatementSide = {
  date: '2026-11-12',
  header: header({
    netAssets: 1_050_000,
    quotaValue: 2.1,
    quotas: 500_000,
    assets: 1_050_000,
  }),
  lines: [
    // preço subiu: 100 × (5100 − 5000) = +10.000
    line({ key: 'cri-a', quantity: 100, price: 5100, value: 510_000 }),
    // quantidade subiu: (1100 − 1000) × 400 = +40.000
    line({ key: 'fii-b', block: 'cotas', quantity: 1100, price: 400, value: 440_000 }),
    // posição nova
    line({ key: 'acao-d', block: 'acoes', quantity: 100, price: 100, value: 10_000 }),
    // cdb-c encerrada; o caixa fica com o resto
    line({
      key: 'caixa',
      block: 'caixa',
      instrumentId: null,
      quantity: null,
      price: null,
      value: 90_000,
    }),
  ],
};

const build = (over: Partial<Parameters<typeof buildConsolidationStatement>[0]> = {}) =>
  buildConsolidationStatement({
    current: today,
    previous: yesterday,
    parallel: null,
    provisions: [],
    checks: [],
    ...over,
  });

describe('demonstrativo da consolidação — ponte do PL', () => {
  it('o PL de hoje é o de ontem mais o resultado do dia mais a captação líquida implícita', () => {
    const { bridge } = build();
    expect(bridge).not.toBeNull();
    // resultado = cotas de ontem × (cota de hoje − cota de ontem) = 500.000 × 0,1
    expect(bridge?.result).toBe(50_000);
    expect(bridge?.netFlow).toBe(0);
    expect(bridge?.residual).toBe(0);
    expect(bridge!.previousNetAssets + bridge!.result + bridge!.netFlow + bridge!.residual).toBe(
      bridge!.currentNetAssets,
    );
    expect(bridge?.dailyReturn).toBeCloseTo(0.05, 10);
  });

  it('cotas novas entram na captação, valorizadas à cota do dia', () => {
    const flow: StatementSide = {
      ...today,
      header: header({ netAssets: 1_100_000, quotaValue: 2, quotas: 550_000, assets: 1_100_000 }),
    };
    const { bridge } = build({ current: flow });
    expect(bridge?.result).toBe(0);
    expect(bridge?.netFlow).toBe(100_000);
    expect(bridge?.quotasChange).toBe(50_000);
    expect(bridge?.residual).toBe(0);
  });

  it('o que sobra entre o PL informado e cotas × cota aparece como diferença', () => {
    const rounded: StatementSide = {
      ...today,
      header: header({
        netAssets: 1_050_000.5,
        quotaValue: 2.1,
        quotas: 500_000,
        assets: 1_050_000.5,
      }),
    };
    expect(build({ current: rounded }).bridge?.residual).toBe(0.5);
  });

  it('sem carteira anterior não há ponte nem variação', () => {
    const statement = build({ previous: null });
    expect(statement.bridge).toBeNull();
    expect(statement.accounts).toEqual([]);
    expect(statement.previousDate).toBeNull();
    expect(statement.reading[0]).toContain('Não há carteira publicada anterior');
    expect(statement.balance.every((row) => row.previous === null && row.change === null)).toBe(
      true,
    );
  });
});

describe('demonstrativo da consolidação — balanço', () => {
  it('abre os ativos por classe, o caixa e o PL, com o anterior, a variação e o peso', () => {
    const { balance } = build();
    const row = (id: string) => balance.find((item) => item.id === id)!;
    expect(row('bloco_titprivado')).toMatchObject({
      previous: 550_000,
      current: 510_000,
      change: -40_000,
    });
    expect(row('bloco_cotas')).toMatchObject({ previous: 400_000, current: 440_000 });
    expect(row('bloco_acoes')).toMatchObject({ previous: 0, current: 10_000 });
    expect(row('caixa')).toMatchObject({ previous: 50_000, current: 90_000, change: 40_000 });
    expect(row('pl')).toMatchObject({ previous: 1_000_000, current: 1_050_000, change: 50_000 });
    expect(row('pl_diferenca').current).toBe(0);
    expect(row('cota')).toMatchObject({ previous: 2, current: 2.1, unit: 'cota' });
    expect(row('bloco_titprivado').weight).toBeCloseTo(510_000 / 1_050_000, 10);
  });

  it('põe a carteira paralela do livro só onde o livro tem o total', () => {
    const { balance } = build({
      parallel: {
        netAssets: 1_049_000,
        quotaValue: 2.098,
        quotas: 500_000,
        assets: 1_049_000,
        cash: 89_000,
        receivables: 0,
        payables: 0,
      },
    });
    const row = (id: string) => balance.find((item) => item.id === id)!;
    expect(row('pl').parallel).toBe(1_049_000);
    expect(row('caixa').parallel).toBe(89_000);
    expect(row('ativos').parallel).toBe(1_138_000);
    expect(row('bloco_acoes').parallel).toBeNull();
  });

  it('o PL pela conta soma o a receber e as cotas em trânsito e subtrai o a pagar', () => {
    const odd: StatementSide = {
      ...today,
      header: header({
        netAssets: 1_050_000,
        assets: 1_000_000,
        receivables: 70_000,
        payables: 30_000,
        toIssue: 20_000,
        toRedeem: 10_000,
      }),
    };
    const row = (id: string) => build({ current: odd }).balance.find((item) => item.id === id)!;
    expect(row('pl_calculado').current).toBe(1_050_000);
    expect(row('a_pagar').current).toBe(-30_000);
    expect(row('pl_diferenca').current).toBe(0);
  });
});

describe('demonstrativo da consolidação — posições', () => {
  const positions = build().positions;
  const of = (key: string) => positions.find((item) => item.key === key)!;

  it('separa o efeito do preço do efeito da quantidade', () => {
    expect(of('cri-a')).toMatchObject({
      situation: 'preco',
      priceEffect: 10_000,
      quantityEffect: 0,
      change: 10_000,
    });
    expect(of('fii-b')).toMatchObject({
      situation: 'quantidade',
      quantityEffect: 40_000,
      priceEffect: 0,
      change: 40_000,
    });
  });

  it('marca a posição nova e a encerrada, com o valor todo como quantidade', () => {
    expect(of('acao-d')).toMatchObject({
      situation: 'nova',
      quantityEffect: 10_000,
      change: 10_000,
    });
    expect(of('cdb-c')).toMatchObject({
      situation: 'encerrada',
      quantityEffect: -50_000,
      change: -50_000,
    });
  });

  it('o caixa, sem quantidade, vira efeito de movimento (outros)', () => {
    expect(of('caixa')).toMatchObject({ otherEffect: 40_000, quantityEffect: 0, priceEffect: 0 });
  });

  it('ordena pela maior variação em valor absoluto', () => {
    expect(positions.map((item) => item.key)).toEqual(
      ['cdb-c', 'cri-a', 'fii-b', 'caixa', 'acao-d'].sort(
        (a, b) => Math.abs(of(b).change) - Math.abs(of(a).change) || of(b).value - of(a).value,
      ),
    );
    expect(positions[0].key).toBe('cdb-c');
  });

  it('a soma dos efeitos fecha com a variação de cada posição', () => {
    for (const item of positions) {
      expect(item.quantityEffect + item.priceEffect + item.otherEffect).toBeCloseTo(item.change, 2);
    }
  });
});

describe('demonstrativo da consolidação — variação por conta e composição', () => {
  it('as contas explicam a variação do PL', () => {
    const { accounts } = build();
    const byId = (id: string) => accounts.find((item) => item.id === id)!;
    expect(byId('posicoes').change).toBe(10_000);
    expect(byId('caixa').change).toBe(40_000);
    expect(accounts.reduce((total, item) => total + item.change, 0)).toBe(50_000);
  });

  it('a diferença entre o PL informado e a conta vira uma linha própria', () => {
    const off: StatementSide = {
      ...today,
      header: header({ netAssets: 1_051_000, assets: 1_050_000 }),
    };
    const { accounts } = build({ current: off });
    expect(accounts.find((item) => item.id === 'sem_conta')?.change).toBe(1000);
  });

  it('a composição pesa cada classe no PL do dia e no do dia anterior', () => {
    const { composition } = build();
    const cotas = composition.find((item) => item.block === 'cotas')!;
    expect(cotas.weight).toBeCloseTo(440_000 / 1_050_000, 10);
    expect(cotas.previousWeight).toBeCloseTo(400_000 / 1_000_000, 10);
    expect(composition[0].value).toBeGreaterThanOrEqual(composition[1].value);
  });
});

describe('demonstrativo da consolidação — leitura e provisões', () => {
  it('conta o dia em frases: PL, cota, cotas, posições, maior variação e caixa', () => {
    const { reading } = build();
    const text = reading.join('\n');
    expect(text).toContain('O PL passou de');
    expect(text).toContain('A cota variou +5,0000%');
    expect(text).toContain('O número de cotas não mudou');
    expect(text).toContain(
      '1 nova(s), 1 encerrada(s), 1 com quantidade alterada e 1 só com variação de preço',
    );
    expect(text).toContain('A maior variação é de cdb-c');
    expect(text).toContain('O caixa foi de');
  });

  it('avisa quando uma conferência não fecha e compara com a paralela', () => {
    const { reading } = build({
      checks: [{ label: 'PL × cota × quantidade', ok: false, severity: 'erro', diff: 12.5 }],
      parallel: {
        netAssets: 1_040_000,
        quotaValue: 2.08,
        quotas: 500_000,
        assets: 1_040_000,
        cash: 80_000,
        receivables: 0,
        payables: 0,
      },
    });
    const text = reading.join('\n');
    expect(text).toContain('Atenção: PL × cota × quantidade não fecha');
    expect(text).toContain('A carteira paralela (livro) estima PL de');
  });

  it('resume as provisões por sentido e ordena pelas maiores', () => {
    const { provisions } = build({
      provisions: [
        { code: '1', direction: 'C', date: '2026-11-12', value: 100 },
        { code: '2', direction: 'D', date: '2026-11-12', value: 300 },
        { code: '3', direction: 'D', date: null, value: 50 },
      ],
    });
    expect(provisions).toMatchObject({ credits: 100, debits: 350, count: 3 });
    expect(provisions.items.map((item) => item.code)).toEqual(['2', '1', '3']);
  });

  it('leva a versão do método', () => {
    expect(build().methodVersion).toBe(CONSOLIDATION_STATEMENT_VERSION);
  });
});
