import { describe, expect, it } from 'vitest';

import type { Composition, Insights, Maturities } from '../../utils/fundAnalysis';
import {
  fundReportFileName,
  renderFundReport,
  type FundReportData,
  type ReportLine,
} from '../../utils/fundReport';

const pageCount = (pdf: Buffer) =>
  (pdf.toString('latin1').match(/\/Type \/Page(?!s)/g) ?? []).length;

const composition = (over: Partial<Composition['credit']> = {}): Composition => ({
  profile: 'FII',
  credit: {
    exposure: 0,
    pctPl: 0,
    pddEstimated: 0,
    pddPctCredit: 0,
    provisionedValue: 0,
    provisionedPctCredit: 0,
    topProvisioned: [],
    ...over,
  },
  issuers: { count: 0, largestPctPl: 0, top5PctPl: 0, top: [] },
  bySegment: [{ key: 'fundos', label: 'Fundos', value: 1_000_000, pctPl: 99.5, count: 3 }],
  byIndexer: [],
  derivatives: {
    hasAny: false,
    grossExposure: 0,
    grossPctPl: 0,
    netExposure: 0,
    shortValue: 0,
    shortPctPl: 0,
    shortCount: 0,
    options: [],
    lending: [],
    lendingNotional: 0,
    lendingPctPl: 0,
  },
  gaps: { creditWithoutProvisionData: false, creditWithoutIssuer: 0 },
});

const insights = (): Insights => ({
  character: { key: 'fundos', pctPl: 99.5 },
  concentration: {
    top1PctPl: 40,
    top5PctPl: 80,
    top10PctPl: 95,
    hhi: 0.25,
    effectiveCount: 4,
    positions: [],
  },
  liquidity: {
    cash: 0,
    publicSecurities: 0,
    listed: 500_000,
    immediate: 500_000,
    immediatePctPl: 50,
    payable: 0,
    receivable: 0,
    coverage: null,
  },
  byType: [],
  funds: null,
  credit: null,
  realEstate: null,
});

const maturities = (withData: boolean): Maturities => ({
  buckets: withData
    ? [{ key: 'ate_1a', label: 'Até 1 ano', value: 400_000, count: 2, pct: 100 }]
    : [],
  noMaturityValue: 0,
  overdueValue: 0,
  weightedAvgTermDays: withData ? 365 : null,
  rates: { headline: withData ? 'CDI + 2,00%' : null } as Maturities['rates'],
  upcoming: withData
    ? [
        {
          description: 'CRI X',
          issuer: null,
          maturity: '2027-03-01',
          marketValue: 100_000,
          indexer: null,
          days: 80,
          riskLevel: null,
        },
      ]
    : [],
  cashflow: [],
  receivable: 0,
  payable: 0,
});

const line = (i: number, over: Partial<ReportLine> = {}): ReportLine => ({
  description: `Ativo ${i}`,
  marketValue: 100_000 - i * 1000,
  pctPl: 10 - i * 0.1,
  averageCost: null,
  accumulatedResult: null,
  accumulatedReturnPct: null,
  hasInstrument: true,
  ...over,
});

const data = (over: Partial<FundReportData> = {}): FundReportData => ({
  generatedAt: new Date('2026-12-15T17:30:00.000Z'),
  engines: 'análise 1.1.0 · custo 1.1.0',
  fund: {
    name: 'FII Único São João',
    cnpj: '12345678000190',
    administrator: 'Administrador S.A.',
    manager: null,
  },
  className: 'Classe Sênior',
  position: {
    date: '2026-12-08',
    reconstruction: false,
    netAssets: 1_000_000,
    quotaValue: 6.410854,
    quotaCount: 156_000,
    previousDate: '2026-11-03',
    plVariationPct: -4.74,
    lineCount: 3,
    identityCloses: true,
    identityDifference: 0,
  },
  accumulatedReturn: -0.1363,
  lines: [line(1), line(2), line(3)],
  cost: { total: 0, withCost: 0, applicable: 3, complete: false },
  composition: composition(),
  insights: insights(),
  maturities: maturities(false),
  fees: { administrationPct: 0.2, managementPct: 1, custodyPct: null },
  ...over,
});

describe('renderFundReport', () => {
  it('gera o PDF da classe: capa e miolo', async () => {
    const pdf = await renderFundReport(data());
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pageCount(pdf)).toBeGreaterThanOrEqual(2);
  });

  it('aceita a carteira da memória de cálculo, sem vencimento, sem custo e sem gestor', async () => {
    const pdf = await renderFundReport(
      data({
        position: {
          ...data().position,
          reconstruction: true,
          previousDate: null,
          plVariationPct: null,
        },
        accumulatedReturn: null,
      }),
    );
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('com crédito, vencimentos, custo apurado e PL que não fecha, o relatório cresce', async () => {
    const plain = pageCount(await renderFundReport(data()));
    const rich = await renderFundReport(
      data({
        position: { ...data().position, identityCloses: false, identityDifference: 1234.56 },
        lines: Array.from({ length: 40 }, (_, i) =>
          line(i, {
            averageCost: 10,
            accumulatedResult: i % 2 ? -500 : 500,
            accumulatedReturnPct: i % 2 ? -1 : 1,
            hasInstrument: i % 5 !== 0,
          }),
        ),
        cost: { total: 12345, withCost: 40, applicable: 40, complete: true },
        composition: composition({
          exposure: 3_000_000,
          pctPl: 60,
          pddEstimated: 30_000,
          pddPctCredit: 1,
          provisionedValue: 20_000,
          provisionedPctCredit: 0.67,
          topProvisioned: [
            {
              description: 'CRI X',
              issuer: 'Emissor Y',
              marketValue: 1_000_000,
              provisionPct: 2,
              provisionValue: 20_000,
              indexer: 'CDI',
              maturity: '2027-03-01',
            },
          ],
        }),
        insights: {
          ...insights(),
          credit: {
            debtors: {
              count: 1,
              largestPctPl: 30,
              top5PctPl: 30,
              top: [
                { key: 'a', name: 'Devedor A', cnpj: null, value: 300_000, pctPl: 30, assets: 1 },
              ],
              withoutDebtor: { count: 2, value: 10_000 },
            },
            byRating: [],
          },
        },
        maturities: maturities(true),
      }),
    );
    expect(pageCount(rich)).toBeGreaterThan(plain);
  });

  it('é reproduzível: os mesmos dados geram o mesmo número de páginas', async () => {
    expect(pageCount(await renderFundReport(data()))).toBe(
      pageCount(await renderFundReport(data())),
    );
  });
});

describe('fundReportFileName', () => {
  it('leva fundo, classe e data-base, sem acento nem espaço', () => {
    expect(fundReportFileName(data())).toBe(
      'Relatorio_Gerencial_FII_Unico_Sao_Joao_Classe_Senior_2026-12-08',
    );
  });
});
