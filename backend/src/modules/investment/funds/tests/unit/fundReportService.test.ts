import { beforeEach, describe, expect, it, vi } from 'vitest';

const overview = vi.hoisted(() => ({
  detail: vi.fn(),
  analysis: vi.fn(),
  dayPortfolio: vi.fn(),
  evolution: vi.fn(),
  classFees: vi.fn(),
}));
vi.mock('../../services/fundOverviewService', () => ({ fundOverviewService: overview }));

import { fundReportService, type FundReportParams } from '../../services/fundReportService';

const FUND = '11111111-1111-4111-8111-111111111111';
const CLASS = '22222222-2222-4222-8222-222222222222';
const asOf = {
  validAt: new Date('2026-12-08T00:00:00Z'),
  knownAt: new Date('2026-12-15T00:00:00Z'),
};

const params = (over: Partial<FundReportParams> = {}): FundReportParams => ({
  fundId: FUND,
  date: '2026-12-08',
  asOf,
  today: '2026-12-15',
  generatedAt: new Date('2026-12-15T17:30:00Z'),
  ...over,
});

const latest = {
  positionId: 'pos-1',
  date: '2026-12-08',
  source: 'anbima_xml',
  reconstruction: false,
  netAssets: 1000,
  quotaValue: 2,
  quotaCount: 500,
  reconciled: true,
};

const klass = { id: CLASS, name: 'Única', kind: 'unica', closed: false, latest };

const analysisResult = {
  analysis: {
    lineCount: 2,
    composition: { bySegment: [] },
    insights: {},
    maturities: {},
  },
};

const day = {
  header: { netAssets: 1000 },
  previous: { date: '2026-11-03' },
  plVariation: 1.5,
  identity: { closes: true, difference: 0 },
  lines: [
    {
      order: 1,
      description: 'BR0000000000',
      issuerCnpj: '41778415000178',
      marketValue: 250,
      instrumentId: null,
    },
    { order: 2, description: 'ARRI11', issuerCnpj: null, marketValue: 750, instrumentId: 'i1' },
  ],
  costs: new Map([[2, { averageCost: 7, accumulatedResult: 50, accumulatedReturnPct: 7.1 }]]),
  costSummary: { total: 50, withCost: 1, applicable: 2, complete: false },
};

async function code(promise: Promise<unknown>): Promise<string | undefined> {
  try {
    await promise;
  } catch (error) {
    return (error as { code?: string }).code;
  }
  return undefined;
}

beforeEach(() => {
  vi.resetAllMocks();
  overview.detail.mockResolvedValue({
    fund: {
      name: 'Fundo X',
      cnpj: '12345678000190',
      administratorName: 'Adm',
      managerName: 'Gestora',
      classes: [klass],
    },
    carrierId: CLASS,
  });
  overview.analysis.mockResolvedValue(analysisResult);
  overview.dayPortfolio.mockResolvedValue(day);
  overview.evolution.mockResolvedValue({ classes: [{ id: CLASS, accumulatedReturn: 0.05 }] });
  overview.classFees.mockResolvedValue({
    fees: { administrationPct: 0.2, managementPct: 1, custodyPct: null },
  });
});

describe('relatório gerencial: os dados', () => {
  it('junta só resultados que os serviços do fundo já calculam', async () => {
    const data = await fundReportService.data(params());
    expect(data.fund).toEqual({
      name: 'Fundo X',
      cnpj: '12345678000190',
      administrator: 'Adm',
      manager: 'Gestora',
    });
    expect(data.className).toBe('Única');
    expect(data.position).toMatchObject({
      date: '2026-12-08',
      netAssets: 1000,
      previousDate: '2026-11-03',
      plVariationPct: 1.5,
      lineCount: 2,
      identityCloses: true,
    });
    expect(data.accumulatedReturn).toBe(0.05);
    expect(data.cost).toEqual({ total: 50, withCost: 1, applicable: 2, complete: false });
    expect(data.fees).toEqual({ administrationPct: 0.2, managementPct: 1, custodyPct: null });
  });

  it('o % do PL e o custo de cada linha vêm do que o motor devolveu', async () => {
    const data = await fundReportService.data(params());
    expect(data.lines[1]).toMatchObject({
      description: 'ARRI11',
      pctPl: 75,
      averageCost: 7,
      accumulatedResult: 50,
      hasInstrument: true,
    });
    expect(data.lines[0]).toMatchObject({ averageCost: null, hasInstrument: false });
  });

  it('o identificador de preenchimento não vira nome: entra o CNPJ do emissor', async () => {
    const data = await fundReportService.data(params());
    expect(data.lines[0]?.description).toBe('Cotas de fundo · CNPJ 41.778.415/0001-78');
  });

  it('sem classe pedida, usa a que carrega a carteira', async () => {
    await fundReportService.data(params());
    expect(overview.analysis).toHaveBeenCalledWith(expect.objectContaining({ classId: CLASS }));
    expect(overview.dayPortfolio).toHaveBeenCalledWith(
      expect.objectContaining({ positionId: 'pos-1' }),
    );
  });

  it('classe que não é do fundo: 404', async () => {
    expect(await code(fundReportService.data(params({ classId: 'outra' })))).toBe(
      'CLASSE_NAO_ENCONTRADA',
    );
  });

  it('classe sem carteira até a data: 409, nada a relatar', async () => {
    overview.detail.mockResolvedValue({
      fund: {
        name: 'Fundo X',
        cnpj: '1',
        administratorName: null,
        managerName: null,
        classes: [{ ...klass, latest: null }],
      },
      carrierId: null,
    });
    expect(await code(fundReportService.data(params()))).toBe('CLASSE_SEM_CARTEIRA');
  });

  it('sem análise da carteira, o mesmo 409', async () => {
    overview.analysis.mockResolvedValue({ analysis: null });
    expect(await code(fundReportService.data(params()))).toBe('CLASSE_SEM_CARTEIRA');
  });
});
