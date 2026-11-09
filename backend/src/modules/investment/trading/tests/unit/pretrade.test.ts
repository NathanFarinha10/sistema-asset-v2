import { describe, expect, it } from 'vitest';

import {
  freezeImpact,
  isPlausibleRate,
  normalizeImpact,
  pretradeCounts,
  simulatePretrade,
  tradeValue,
  type ComplianceRule,
  type PretradeFlow,
  type PretradePosition,
  type PretradeTrade,
} from '../../utils/pretrade';

// Portados de `pretrade.test.ts` do sistema anterior (pacote esteira-e-comite): 24 dos 40.
// Ficam fora os 10 de `matchExecution` (a aderência por texto vira vínculo explícito com a
// boleta) e os 5 de resgate × liquidez, que dependem do pacote de risco.

const TODAY = '2026-09-17';
const close = (actual: number, expected: number, tolerance = 0.05) =>
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tolerance);

const pos = (over: Partial<PretradePosition>): PretradePosition => ({
  segment: 'credito_privado',
  description: 'papel',
  issuer: null,
  indexer: null,
  marketValue: 0,
  rate: null,
  maturity: null,
  ...over,
});

/** Carteira de 10 milhões: 6 em crédito, 4 em caixa. */
const portfolio = (): PretradePosition[] => [
  pos({
    description: 'CRI A',
    issuer: 'Alfa',
    marketValue: 6_000_000,
    rate: 8,
    maturity: '2031-09-17',
    indexer: 'IPCA',
  }),
  pos({ description: 'Caixa', segment: 'caixa', marketValue: 4_000_000 }),
];
const PL = 10_000_000;

const buy = (over: Partial<PretradeTrade> = {}): PretradeTrade => ({
  side: 'compra',
  segment: 'credito_privado',
  description: 'CRI B',
  issuer: 'Beta',
  indexer: 'IPCA',
  amount: 2_000_000,
  quantity: null,
  unitPrice: null,
  rate: null,
  maturity: null,
  ...over,
});

const simulate = (
  trades: PretradeTrade[],
  flows: PretradeFlow[] = [],
  rules: ComplianceRule[] = [],
) => simulatePretrade({ positions: portfolio(), netWorth: PL, rules, trades, flows, today: TODAY });

describe('pré-trade — financeiro da operação', () => {
  it('quantidade × preço manda quando os dois vêm preenchidos', () => {
    expect(tradeValue(buy({ quantity: 1000, unitPrice: 1500, amount: 1 }))).toBe(1_500_000);
  });

  it('sem quantidade ou sem preço, vale o financeiro digitado', () => {
    expect(tradeValue(buy({ quantity: 1000, unitPrice: null, amount: 900 }))).toBe(900);
    expect(tradeValue(buy({ quantity: null, unitPrice: 1500, amount: 900 }))).toBe(900);
  });
});

describe('pré-trade — caixa, PL e composição', () => {
  it('compra troca caixa por ativo sem mexer no PL', () => {
    const s = simulate([buy()]);
    expect(s.netWorthBefore).toBe(PL);
    expect(s.netWorthAfter).toBe(PL);
    expect(s.netCashImpact).toBe(-2_000_000);
    close(s.before.cashPct, 40);
    close(s.after.cashPct, 20);
  });

  it('venda devolve caixa', () => {
    const s = simulate([
      buy({ side: 'venda', description: 'CRI A', issuer: 'Alfa', amount: 1_000_000 }),
    ]);
    expect(s.netCashImpact).toBe(1_000_000);
    close(s.after.cashPct, 50);
  });

  it('captação aumenta o PL e o caixa', () => {
    const s = simulate([], [{ kind: 'captacao', amount: 5_000_000 }]);
    expect(s.netWorthAfter).toBe(15_000_000);
    expect(s.netCashImpact).toBe(5_000_000);
    close(s.after.cashPct, (9_000_000 / 15_000_000) * 100);
  });

  it('resgate reduz o PL: o que era 60% do PL vira concentração maior', () => {
    const s = simulate([], [{ kind: 'resgate', amount: 3_000_000 }]);
    expect(s.netWorthAfter).toBe(7_000_000);
    close(s.before.largestIssuerPct, 60);
    close(s.after.largestIssuerPct, (6_000_000 / 7_000_000) * 100);
  });

  it('comprar mais do que o caixa deixa o caixa negativo, e isso é bloqueante', () => {
    const s = simulate([buy({ amount: 6_000_000 })]);
    expect(s.after.cashPct).toBeLessThan(0);
    expect(s.alerts.some((a) => a.id === 'caixa_negativo' && a.level === 'bloqueante')).toBe(true);
    expect(pretradeCounts(s).blocking).toBe(1);
  });
});

describe('pré-trade — carrego e prazo', () => {
  it('a carteira projetada tem uma única linha de caixa', () => {
    const s = simulate([buy({ amount: 1_000_000 })]);
    const cash = s.after.bySegment.filter((b) => b.segment === 'caixa');
    expect(cash).toHaveLength(1);
    close(cash[0].value, 3_000_000, 1);
  });

  it('carrego é média ponderada só dos ativos com taxa, e a cobertura acompanha', () => {
    const s = simulate([]);
    close(s.before.carryPct, 8, 0.01);
    close(s.before.carryCoveragePct, 60, 0.01);
  });

  it('comprar papel mais caro puxa o carrego para cima', () => {
    const s = simulate([buy({ rate: 12, amount: 2_000_000 })]);
    close(s.after.carryPct, 9, 0.01);
    close(s.after.carryCoveragePct, 80, 0.01);
  });

  it('cobertura não passa de 100% quando as posições somam mais que o PL', () => {
    const s = simulatePretrade({
      positions: portfolio(),
      netWorth: 2_000_000,
      rules: [],
      trades: [],
      today: TODAY,
    });
    expect(s.before.carryCoveragePct).toBeLessThanOrEqual(100);
    expect(s.before.durationCoveragePct).toBeLessThanOrEqual(100);
  });

  it('prazo médio considera o vencimento das compras', () => {
    const s = simulate([buy({ maturity: '2027-09-17', amount: 2_000_000 })]);
    close(s.before.durationYears, 5);
    close(s.after.durationYears, 4);
  });

  it('compra sem taxa não entra na média e a tela é avisada', () => {
    const s = simulate([buy({ rate: null })]);
    close(s.after.carryPct, 8, 0.01);
    expect(s.alerts.some((a) => a.id === 'sem_taxa')).toBe(true);
  });

  it('taxa absurda do XML é descartada em vez de estragar a média', () => {
    const s = simulatePretrade({
      positions: [
        pos({ description: 'CRI ok', marketValue: 5_000_000, rate: 10 }),
        pos({ description: 'CRI lixo', marketValue: 5_000_000, rate: 3960.19 }),
      ],
      netWorth: 10_000_000,
      rules: [],
      trades: [],
      today: TODAY,
    });
    close(s.before.carryPct, 10, 0.01);
    close(s.before.carryCoveragePct, 50, 0.01);
    expect(isPlausibleRate(3960.19)).toBe(false);
    expect(isPlausibleRate(11.24)).toBe(true);
    expect(isPlausibleRate(0)).toBe(true);
    expect(isPlausibleRate(null)).toBe(false);
  });

  it('cobertura fraca do carrego é avisada, não escondida', () => {
    expect(simulate([]).alerts.some((a) => a.id === 'carrego_pouca_cobertura')).toBe(false);
    const weak = simulatePretrade({
      positions: [
        pos({ description: 'sem taxa', marketValue: 8_000_000 }),
        pos({ description: 'com taxa', marketValue: 2_000_000, rate: 9 }),
      ],
      netWorth: 10_000_000,
      rules: [],
      trades: [],
      today: TODAY,
    });
    expect(weak.alerts.some((a) => a.id === 'carrego_pouca_cobertura')).toBe(true);
  });

  it('exposição por indexador soma a operação', () => {
    const s = simulate([buy({ indexer: 'CDI', amount: 2_000_000 })]);
    close(s.after.byIndexer.find((i) => i.indexer === 'CDI')?.pct ?? 0, 20);
  });
});

describe('pré-trade — enquadramento CVM/ANBIMA', () => {
  const rule = (over: Partial<ComplianceRule> = {}): ComplianceRule => ({
    id: 'r1',
    name: 'Máximo por emissor',
    kind: 'issuer_max',
    target: null,
    limitPct: 60,
    direction: 'max',
    severity: 'bloqueante',
    source: 'cvm175',
    active: true,
    ...over,
  });

  it('a regra é avaliada na carteira projetada, não só na atual', () => {
    const s = simulate([buy({ issuer: 'Alfa', amount: 2_000_000 })], [], [rule()]);
    close(s.complianceBefore[0].actual, 60);
    close(s.complianceAfter[0].actual, 80);
    expect(s.complianceAfter[0].ok).toBe(false);
  });

  it('romper uma regra que estava ok aparece como rompimento novo e bloqueia', () => {
    const s = simulate([buy({ issuer: 'Alfa', amount: 2_000_000 })], [], [rule()]);
    expect(s.newBreaches).toHaveLength(1);
    expect(pretradeCounts(s).blocking).toBe(1);
  });

  it('regra que já estava rompida antes não vira rompimento novo', () => {
    const s = simulate([buy({ issuer: 'Beta', amount: 500_000 })], [], [rule({ limitPct: 50 })]);
    expect(s.complianceBefore[0].ok).toBe(false);
    expect(s.newBreaches).toEqual([]);
  });

  it('operação que reenquadra a carteira é reconhecida como tal', () => {
    const s = simulate(
      [buy({ side: 'venda', description: 'CRI A', issuer: 'Alfa', amount: 2_000_000 })],
      [],
      [rule({ limitPct: 50 })],
    );
    expect(s.curedBreaches).toHaveLength(1);
    expect(s.alerts.some((a) => a.level === 'info' && a.id.startsWith('cured:'))).toBe(true);
  });

  it('regra inativa não entra na conta', () => {
    const s = simulate([buy({ issuer: 'Alfa' })], [], [rule({ active: false })]);
    expect(s.complianceAfter).toEqual([]);
  });

  it('sem regras cadastradas, a simulação não inventa rompimento', () => {
    const s = simulate([buy()]);
    expect(s.complianceAfter).toEqual([]);
    expect(pretradeCounts(s).blocking).toBe(0);
  });
});

describe('pré-trade — impacto congelado', () => {
  const now = new Date('2026-09-17T12:00:00Z');

  it('congela os números e o enquadramento do dia', () => {
    const s = simulate(
      [buy({ issuer: 'Alfa', amount: 2_000_000, rate: 12 })],
      [],
      [
        {
          id: 'r1',
          name: 'Máximo por emissor',
          kind: 'issuer_max',
          target: null,
          limitPct: 60,
          direction: 'max',
          severity: 'bloqueante',
          source: 'cvm175',
          active: true,
        },
      ],
    );
    const impact = freezeImpact(s, '2026-09-16', now);
    expect(impact.baseDate).toBe('2026-09-16');
    expect(impact.netWorthBefore).toBe(PL);
    expect(impact.netCashImpact).toBe(-2_000_000);
    const cash = impact.metrics.find((m) => m.label === 'Caixa');
    close(cash?.before ?? 0, 40);
    close(cash?.after ?? 0, 20);
    expect(impact.compliance).toHaveLength(1);
    expect(impact.compliance[0].okAfter).toBe(false);
    close(impact.compliance[0].before, 60);
    close(impact.compliance[0].after, 80);
    expect(impact.engineVersion).toBe('1.0.0');
  });

  it('impacto ausente ou estranho não quebra a leitura', () => {
    for (const input of [null, undefined, 42, 'x', {}, { metrics: 'não é lista' }]) {
      expect(normalizeImpact(input)).toBeNull();
    }
  });

  it('impacto gravado volta íntegro', () => {
    const original = freezeImpact(simulate([buy()]), '2026-09-16', now);
    const read = normalizeImpact(JSON.parse(JSON.stringify(original)));
    expect(read?.metrics).toHaveLength(original.metrics.length);
    expect(read?.netCashImpact).toBe(original.netCashImpact);
  });
});
