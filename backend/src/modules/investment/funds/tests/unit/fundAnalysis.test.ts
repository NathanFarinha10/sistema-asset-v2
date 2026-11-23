import { describe, expect, it } from 'vitest';

import {
  computeComposition,
  computeMaturities,
  computeRateSummary,
  fundProfile,
  rateFamily,
  segmentOf,
  type AnalysisLine,
} from '../../utils/fundAnalysis';

// Os casos vêm de `pagina-fundo-caracterizacao.test.ts` (pacote pagina-fundo), adaptados às
// linhas da carteira da plataforma nova.
const line = (o: Partial<AnalysisLine>): AnalysisLine => ({
  block: 'titprivado',
  category: null,
  description: 'X',
  code: null,
  issuerCnpj: null,
  issuerLabel: null,
  indexer: null,
  maturity: null,
  marketValue: 0,
  notional: 0,
  operation: null,
  provisionPct: null,
  riskLevel: null,
  fields: {},
  ...o,
});

describe('perfil e segmento', () => {
  it('perfil pelo tipo ANBIMA: 431 e Fiagro não têm perfil próprio', () => {
    expect(fundProfile('348')).toBe('FIDC');
    expect(fundProfile('374')).toBe('FII');
    expect(fundProfile('1353')).toBe('FII');
    expect(fundProfile('331')).toBe('MULTIMERCADO');
    expect(fundProfile('431')).toBe('OUTRO');
    expect(fundProfile(null)).toBe('OUTRO');
  });

  it('o segmento é o da categoria do cadastro; sem cadastro, o do bloco', () => {
    expect(segmentOf({ block: 'cotas', category: null })).toBe('fundos');
    expect(segmentOf({ block: 'titprivado', category: 'cota_fidc' })).toBe('fundos');
    expect(segmentOf({ block: 'desconhecido', category: null })).toBeNull();
  });
});

describe('Análise › Composição', () => {
  it('PDD estimada = valor × % de provisão do XML; média sobre o crédito (regra 12)', () => {
    const a = computeComposition(
      [
        line({ marketValue: 1_000_000, provisionPct: 10, issuerCnpj: 'A' }),
        line({ marketValue: 3_000_000, issuerCnpj: 'B' }),
        line({ block: 'caixa', marketValue: 1_000_000 }),
      ],
      5_000_000,
      '348',
    );
    expect(a.profile).toBe('FIDC');
    expect(a.credit.exposure).toBe(4_000_000);
    expect(a.credit.pctPl).toBeCloseTo(80);
    expect(a.credit.pddEstimated).toBeCloseTo(100_000);
    expect(a.credit.pddPctCredit).toBeCloseTo(2.5);
    expect(a.credit.provisionedPctCredit).toBeCloseTo(25);
    expect(a.issuers.largestPctPl).toBeCloseTo(60);
    expect(a.issuers.count).toBe(2);
  });

  it('ativo sem emissor não entra na concentração; a memória sem PDD fica marcada', () => {
    // Real Estate Related FIDC (memória de cálculo): crédito sem emissor e sem % de provisão.
    const a = computeComposition([line({ marketValue: 9_187_571.56 })], 10_609_941.71, '348');
    expect(a.issuers.count).toBe(0);
    expect(a.issuers.largestPctPl).toBe(0);
    expect(a.credit.pctPl).toBeCloseTo(86.59, 2);
    expect(a.gaps).toEqual({ creditWithoutProvisionData: true, creditWithoutIssuer: 1 });
  });

  it('derivativos: exposição bruta sem caixa nem aluguel; vendido pelo nocional (regra 13)', () => {
    const d = computeComposition(
      [
        line({ block: 'acoes', marketValue: 1_000, notional: 1_000, operation: 'C' }),
        line({ block: 'acoes', marketValue: -300, notional: 300, operation: 'V' }),
        line({ block: 'acoes', marketValue: 0, notional: 500, operation: 'T' }),
        line({ block: 'caixa', marketValue: 200, notional: 200 }),
      ],
      1_000,
      '331',
    ).derivatives;
    expect(d.grossExposure).toBe(1_300);
    expect(d.netExposure).toBe(700);
    expect(d.shortValue).toBe(300);
    expect(d.lendingNotional).toBe(500);
    expect(d.lendingPctPl).toBe(50);
    expect(d.hasAny).toBe(true);
  });
});

describe('Análise › Vencimentos', () => {
  it('faixas por dias corridos; prazo médio só dos não vencidos (regra 14)', () => {
    const m = computeMaturities(
      [
        line({ maturity: '2026-12-31', marketValue: 100 }),
        line({ maturity: '2030-01-01', marketValue: 300 }),
        line({ maturity: '2026-01-01', marketValue: 50 }),
        line({ maturity: null, marketValue: 1_000 }),
        line({ block: 'caixa', marketValue: 999 }),
      ],
      [],
      '2026-09-25',
    );
    expect(m.overdueValue).toBe(50);
    expect(m.noMaturityValue).toBe(1_000);
    expect(m.buckets.find((b) => b.key === 'ate_6m')?.value).toBe(100);
    expect(m.buckets.find((b) => b.key === '2_5a')?.value).toBe(300);
    expect(m.weightedAvgTermDays).toBe(Math.round((100 * 97 + 300 * 1194) / 400));
  });

  it('carteira sem vencimento (memória de cálculo) não tem prazo médio', () => {
    const m = computeMaturities([line({ marketValue: 9_531_652.21 })], [], '2026-09-25');
    expect(m.weightedAvgTermDays).toBeNull();
    expect(m.noMaturityValue).toBe(9_531_652.21);
  });

  it('o fluxo das provisões datadas separa o que vem a receber e a pagar', () => {
    const m = computeMaturities(
      [],
      [
        { code: '1', direction: 'C', date: '2026-10-01', value: 10 },
        { code: '2', direction: 'D', date: '2026-10-02', value: 4 },
        { code: '3', direction: 'C', date: '2026-09-01', value: 99 },
        { code: '4', direction: 'C', date: null, value: 7 },
      ],
      '2026-09-25',
    );
    expect(m.cashflow).toHaveLength(3);
    expect(m.receivable).toBe(10);
    expect(m.payable).toBe(4);
  });
});

describe('taxa média por família (regra 15)', () => {
  it('ponderada pelo valor, com o rótulo da tela', () => {
    const r = computeRateSummary([
      line({ indexer: 'IAP', fields: { coupom: '7' }, marketValue: 100 }),
      line({ indexer: 'IAP', fields: { coupom: '9' }, marketValue: 300 }),
      line({ indexer: 'DI1', fields: { percindex: '110', coupom: '0' }, marketValue: 100 }),
    ]);
    expect(r.headline).toBe('IPCA + 8,50%');
    expect(r.families.map((f) => f.label)).toContain('110,00% do CDI');
  });

  it('o CDI se divide em "% do CDI" e "CDI + spread"', () => {
    expect(rateFamily('DI1', null, 108)).toBe('cdi_pct');
    expect(rateFamily('DI1', 3.96, 100)).toBe('cdi_spread');
  });

  it('a taxa implausível fica fora da média e aparece listada (HGI ATIV: era "146,44%")', () => {
    const r = computeRateSummary([
      line({
        description: 'CRI 23E2052806',
        fields: { coupom: '107.40' },
        indexer: 'IAP',
        marketValue: 1_050_053.73,
      }),
      line({
        description: 'CRI 22J1206765',
        fields: { coupom: '167.75' },
        indexer: 'IAP',
        marketValue: 1_924_207.88,
      }),
    ]);
    expect(r.headline).toBeNull();
    expect(r.excluded.map((e) => e.description)).toEqual(['CRI 23E2052806', 'CRI 22J1206765']);
  });
});
