import { describe, expect, it } from 'vitest';

import type { ComplianceRule } from '@shared/domain/complianceRules';

import {
  blockOfSegment,
  freezeSimulation,
  projectLines,
  simulatedRedemptions,
  simulateOperation,
  stressShocks,
  type SimInput,
  type SimInstrument,
  type SimLine,
} from '../../utils/simulator';

const line = (over: Partial<SimLine>): SimLine => ({
  classId: 'c1',
  block: 'titprivado',
  description: 'Papel',
  isin: null,
  code: null,
  issuerCnpj: null,
  indexer: null,
  marketValue: 0,
  exposure: 'propria',
  instrumentId: null,
  maturity: null,
  hasRepo: false,
  rate: null,
  ...over,
});

const instruments = new Map<string, SimInstrument>([
  ['cri-a', { name: 'CRI A', category: 'cri', issuerCnpj: '11111111000111', desk: 'credito' }],
  ['cri-b', { name: 'CRI B', category: 'cri', issuerCnpj: '22222222000122', desk: 'credito' }],
]);

const baseLines: SimLine[] = [
  line({ instrumentId: 'cri-a', marketValue: 300, maturity: '2030-01-01', rate: 12 }),
  line({ instrumentId: 'cri-a', marketValue: 100, maturity: '2030-01-01', rate: 12 }),
  line({ instrumentId: 'cri-b', marketValue: 200, maturity: '2029-01-01', rate: 11 }),
  line({ block: 'caixa', description: 'Caixa', marketValue: 400 }),
];

const issuerRule: ComplianceRule = {
  id: 'r1',
  name: 'Máximo por emissor',
  kind: 'issuer_max',
  target: null,
  limitPct: 40,
  direction: 'max',
  severity: 'bloqueante',
  source: 'regulamento',
  active: true,
};

const input = (over: Partial<SimInput> = {}): SimInput => ({
  classId: 'c1',
  lines: baseLines,
  classNetAssets: new Map([['c1', 1000]]),
  complianceBase: { classIds: ['c1'], skipIntraFund: false },
  instruments,
  issuerNames: new Map(),
  rules: [issuerRule],
  liquidity: {
    profiles: new Map(),
    condominium: 'aberto',
    horizonDays: 30,
    queuedAmount: 0,
    largestHolder: null,
  },
  scenarios: [{ id: 's1', name: 'Crédito −10%', shocks: { cri: -10 } }],
  trades: [],
  flows: [],
  asOf: '2026-11-13',
  today: '2026-11-15',
  ...over,
});

describe('projectLines', () => {
  it('compra acrescenta a linha e tira do caixa; o PL não muda', () => {
    const p = projectLines({
      ...input(),
      trades: [
        {
          side: 'compra',
          instrumentId: 'cri-b',
          description: '',
          segment: null,
          issuerCnpj: null,
          indexer: null,
          amount: 150,
        },
      ],
    });
    expect(p.cashDelta).toBe(-150);
    expect(p.lines.find((l) => l.block === 'caixa')?.marketValue).toBe(250);
    expect(p.lines.filter((l) => l.instrumentId === 'cri-b')).toHaveLength(2);
    expect(p.classNetAssets.get('c1')).toBe(1000);
  });

  it('venda reduz as linhas do instrumento na proporção', () => {
    const p = projectLines({
      ...input(),
      trades: [
        {
          side: 'venda',
          instrumentId: 'cri-a',
          description: '',
          segment: null,
          issuerCnpj: null,
          indexer: null,
          amount: 200,
        },
      ],
    });
    const a = p.lines.filter((l) => l.instrumentId === 'cri-a').map((l) => l.marketValue);
    expect(a).toEqual([150, 50]);
    expect(p.cashDelta).toBe(200);
    expect(p.oversold).toEqual([]);
  });

  it('vender mais do que há vende só o que há e registra', () => {
    const p = projectLines({
      ...input(),
      trades: [
        {
          side: 'venda',
          instrumentId: 'cri-b',
          description: '',
          segment: null,
          issuerCnpj: null,
          indexer: null,
          amount: 500,
        },
      ],
    });
    expect(p.cashDelta).toBe(200);
    expect(p.oversold[0]).toMatchObject({ instrumentId: 'cri-b', requested: 500, available: 200 });
  });

  it('captação e resgate mudam caixa e PL da classe; quantidade × preço manda', () => {
    const p = projectLines({
      ...input(),
      trades: [
        {
          side: 'compra',
          instrumentId: null,
          description: 'Ativo livre',
          segment: 'fundos',
          issuerCnpj: null,
          indexer: null,
          amount: 999,
          quantity: 10,
          unitPrice: 5,
        },
      ],
      flows: [
        { kind: 'captacao', amount: 100, date: null },
        { kind: 'resgate', amount: 300, date: '2026-11-20' },
      ],
    });
    expect(p.classNetAssets.get('c1')).toBe(800);
    expect(p.cashDelta).toBe(-250);
    expect(p.lines.find((l) => l.description === 'Ativo livre')?.block).toBe('cotas');
  });
});

describe('simulateOperation', () => {
  it('a compra que rompe a regra cadastrada é novo rompimento bloqueante', () => {
    const sim = simulateOperation(
      input({
        trades: [
          {
            side: 'compra',
            instrumentId: 'cri-b',
            description: '',
            segment: null,
            issuerCnpj: null,
            indexer: null,
            amount: 300,
          },
        ],
      }),
    );
    expect(sim.before.checks[0].ok).toBe(true);
    expect(sim.after.checks[0].actual).toBeCloseTo(50);
    expect(sim.newBreaches).toHaveLength(1);
    expect(sim.counts.blocking).toBe(1);
  });

  it('o resgate simulado entra no exigido e a cobertura pode ficar insuficiente', () => {
    const sim = simulateOperation(
      input({ flows: [{ kind: 'resgate', amount: 350, date: '2026-11-20' }] }),
    );
    expect(sim.before.coverage.ok).toBe(true);
    expect(sim.after.coverage.required).toBe(350);
    expect(sim.after.coverage.available).toBeCloseTo(50);
    expect(sim.after.coverage.ok).toBe(false);
    expect(sim.alerts.some((a) => a.id === 'cobertura_insuficiente')).toBe(true);
  });

  it('o stress é medido antes e depois', () => {
    const sim = simulateOperation(
      input({
        trades: [
          {
            side: 'venda',
            instrumentId: 'cri-a',
            description: '',
            segment: null,
            issuerCnpj: null,
            indexer: null,
            amount: 400,
          },
        ],
      }),
    );
    expect(sim.before.stress[0].pnl).toBeCloseTo(-60);
    expect(sim.after.stress[0].pnl).toBeCloseTo(-20);
    expect(sim.after.hhiIssuer).toBeCloseTo(1);
  });

  it('venda acima do que há é bloqueante', () => {
    const sim = simulateOperation(
      input({
        trades: [
          {
            side: 'venda',
            instrumentId: 'cri-b',
            description: '',
            segment: null,
            issuerCnpj: null,
            indexer: null,
            amount: 900,
          },
        ],
      }),
    );
    expect(sim.alerts.find((a) => a.id === 'venda_acima:cri-b')?.level).toBe('bloqueante');
    expect(sim.counts.blocking).toBe(1);
  });

  it('o impacto congelado leva liquidez e risco', () => {
    const sim = simulateOperation(input());
    const frozen = freezeSimulation(sim, '2026-11-13', new Date('2026-11-15T12:00:00Z'));
    expect(frozen.engineVersion).toBe('1.1.0');
    expect(frozen.liquidity?.coverageAfter.status).toBe('avaliada');
    expect(frozen.risk?.stress).toHaveLength(1);
  });
});

describe('auxiliares', () => {
  it('o bloco do ativo livre vem do segmento', () => {
    expect(blockOfSegment('titulos_publicos')).toBe('titpublico');
    expect(blockOfSegment('caixa')).toBe('caixa');
  });

  it('só os resgates dentro do prazo contam', () => {
    const flows = [
      { kind: 'resgate' as const, amount: 10, date: '2026-11-20' },
      { kind: 'resgate' as const, amount: 20, date: '2027-03-01' },
      { kind: 'captacao' as const, amount: 99, date: null },
      { kind: 'resgate' as const, amount: 5, date: null },
    ];
    expect(simulatedRedemptions(flows, '2026-11-15', 30)).toBe(15);
    expect(simulatedRedemptions(flows, '2026-11-15', null)).toBe(0);
  });

  it('choques fora das categorias são ignorados', () => {
    expect(stressShocks({ cri: -5, inventada: -9, cra: 'x' })).toEqual({ cri: -5 });
    expect(stressShocks(null)).toEqual({});
  });
});
