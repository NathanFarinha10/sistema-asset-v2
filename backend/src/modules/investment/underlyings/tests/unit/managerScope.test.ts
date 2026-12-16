import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ManagerScope } from '@shared/domain/managerScope';

import { creditAssessmentService } from '../../services/creditAssessmentService';
import { creditDecisionService } from '../../services/creditDecisionService';
import { creditReadService } from '../../services/creditReadService';
import { fundIdOfCredit, type CreditSource, type VehicleSource } from '../../utils/creditView';

/** Fundos do teste e a gestora (CNPJ) de cada um; `fx` não tem gestora conhecida. */
const FUNDS = vi.hoisted(() => {
  const funds: Record<string, string | null> = {
    fa: '11111111000111',
    fb: '22222222000122',
    fx: null,
  };
  return funds;
});

const credits = vi.hoisted(() => ({
  listCredits: vi.fn(),
  vehiclesAt: vi.fn(),
  creditById: vi.fn(),
  seriesFacts: vi.fn(),
  factHistory: vi.fn(),
}));
const runs = vi.hoisted(() => ({
  latestRun: vi.fn(),
  listRuns: vi.fn(),
  activeMethodology: vi.fn(),
}));
const decisions = vi.hoisted(() => ({
  analysisHistory: vi.fn(),
  findExecutionEvent: vi.fn(),
  findTransfer: vi.fn(),
}));
const servicer = vi.hoisted(() => ({
  absentInstrumentIds: vi.fn(),
  openPendenciesOf: vi.fn(),
}));

vi.mock('@shared/database/managerScope', async () => {
  const { AppError } = await import('@shared/errors');
  const inScope = (scope: ManagerScope, fundId: string) => {
    const manager = FUNDS[fundId];
    return scope.all || (manager !== null && scope.managerCnpjs.includes(manager));
  };
  return {
    fundIdsInScope: async (scope: ManagerScope) =>
      scope.all ? null : new Set(Object.keys(FUNDS).filter((id) => inScope(scope, id))),
    assertFundsInScope: async (scope: ManagerScope, ids: readonly string[]) => {
      if (ids.some((id) => id in FUNDS && !inScope(scope, id))) {
        throw new AppError('Fundo de outra gestora.', 403, { code: 'FORA_DA_GESTORA' });
      }
    },
  };
});
vi.mock('@shared/database/approvalRequests', () => ({ openApprovalRequest: vi.fn() }));
vi.mock('../../repositories/creditRepository', () => credits);
vi.mock('../../repositories/creditAssessmentRepository', () => runs);
vi.mock('../../repositories/creditDecisionRepository', () => decisions);
vi.mock('../../repositories/servicerRepository', () => servicer);

const scopeOf = (...managerCnpjs: string[]): ManagerScope => ({
  userId: 'u',
  all: false,
  managerCnpjs,
});
const ALL: ManagerScope = { userId: 'adm', all: true, managerCnpjs: [] };
const A = scopeOf('11111111000111');
const OUT = { code: 'FORA_DA_GESTORA', statusCode: 403 };
const refused = (promise: Promise<unknown>) => expect(promise).rejects.toMatchObject(OUT);
const KNOWN_AT = new Date('2026-12-16T12:00:00.000Z');

/** Veículos do teste: v1 é do fundo fa, v2 do fb e v3 não tem fundo. */
const vehicles = new Map<string, VehicleSource>([
  ['v1', { id: 'v1', name: 'FIDC A', fundId: 'fa', fundName: 'Fundo A' }],
  ['v2', { id: 'v2', name: 'FIDC B', fundId: 'fb', fundName: 'Fundo B' }],
  ['v3', { id: 'v3', name: 'FIDC C', fundId: null, fundName: null }],
]);

const source = (instrumentId: string, vehicleId: string | null): CreditSource => ({
  instrumentId,
  name: `CCI ${instrumentId}`,
  identifiers: [],
  fact: {
    id: `fact-${instrumentId}`,
    dataBase: '2026-11-30',
    source: 'servicer',
    vehicleId,
    debtorName: 'DEVEDOR',
    balance: 1000,
    collateralValue: 2000,
    overdueAmount: null,
    daysPastDue: 0,
    paidInstallments: 1,
    totalInstallments: 12,
    rate: 14,
    indexer: 'IPCA',
    duration: 3,
    maturity: '2030-01-01',
    issuedMonth: '2022-05',
    issuedAmount: null,
    purpose: null,
    behavior: null,
    amortization: null,
    details: {},
  },
  corrections: [],
  executions: [],
  analysis: [],
  collateral: null,
  transfers: [],
});

const CREDIT_A = source('i1', 'v1');
const CREDIT_B = source('i2', 'v2');
const CREDIT_NO_FUND = source('i3', 'v3');
const CREDIT_NO_VEHICLE = source('i4', null);

beforeEach(() => {
  vi.resetAllMocks();
  credits.vehiclesAt.mockResolvedValue(vehicles);
  runs.latestRun.mockResolvedValue(null);
  servicer.absentInstrumentIds.mockResolvedValue(new Set());
  servicer.openPendenciesOf.mockResolvedValue([]);
  decisions.analysisHistory.mockResolvedValue([]);
});

describe('o fundo da CCI', () => {
  it('é o do veículo do fato', () => {
    expect(fundIdOfCredit(CREDIT_A, vehicles)).toBe('fa');
    expect(fundIdOfCredit(CREDIT_B, vehicles)).toBe('fb');
  });

  it('é o do veículo que o analista corrigiu', () => {
    const corrected = { ...CREDIT_A, corrections: [{ field: 'vehicle', value: 'fidc b' }] };

    expect(fundIdOfCredit(corrected, vehicles)).toBe('fb');
  });

  it('é nulo sem veículo ou com veículo sem fundo', () => {
    expect(fundIdOfCredit(CREDIT_NO_FUND, vehicles)).toBeNull();
    expect(fundIdOfCredit(CREDIT_NO_VEHICLE, vehicles)).toBeNull();
  });
});

describe('lista de CCIs por gestora', () => {
  beforeEach(() => {
    credits.listCredits.mockResolvedValue([CREDIT_A, CREDIT_B, CREDIT_NO_FUND, CREDIT_NO_VEHICLE]);
  });

  it('mostra só as CCIs dos fundos da gestora, com os totais só delas', async () => {
    const { items, totals } = await creditReadService.list(KNOWN_AT, '2026-12-16', A);

    expect(items.map((i) => i.id)).toEqual(['i1']);
    expect(totals.count).toBe(1);
    expect(totals.balance).toBe(1000);
  });

  it('"todas" e a leitura interna não filtram', async () => {
    const all = await creditReadService.list(KNOWN_AT, '2026-12-16', ALL);
    const internal = await creditReadService.list(KNOWN_AT, '2026-12-16');

    expect(all.items).toHaveLength(4);
    expect(all.totals.count).toBe(4);
    expect(internal.items).toHaveLength(4);
  });

  it('quem não tem gestora não vê nenhuma CCI', async () => {
    const { items } = await creditReadService.list(KNOWN_AT, '2026-12-16', scopeOf());

    expect(items).toEqual([]);
  });
});

describe('ficha de CCI por gestora', () => {
  it('recusa a CCI de um fundo de outra gestora e a sem fundo', async () => {
    credits.creditById.mockResolvedValueOnce(CREDIT_B);
    await refused(creditReadService.detail('i2', KNOWN_AT, '2026-12-16', A));

    credits.creditById.mockResolvedValueOnce(CREDIT_NO_FUND);
    await refused(creditReadService.detail('i3', KNOWN_AT, '2026-12-16', A));
  });

  it('a CCI que não existe segue com o 404', async () => {
    credits.creditById.mockResolvedValue(null);

    const read = creditReadService.detail('nada', KNOWN_AT, '2026-12-16', A);

    await expect(read).rejects.toMatchObject({ statusCode: 404 });
  });

  it('confere o escopo antes das escritas do analista', async () => {
    const byId = new Map([
      ['i1', CREDIT_A],
      ['i2', CREDIT_B],
    ]);
    credits.creditById.mockImplementation(async (id: string) => byId.get(id) ?? null);

    await refused(creditReadService.assertCreditInScope('i2', A));
    await creditReadService.assertCreditInScope('i1', A);
    await creditReadService.assertCreditInScope('nada', A);
    credits.creditById.mockClear();
    await creditReadService.assertCreditInScope('i2', ALL);
    expect(credits.creditById).not.toHaveBeenCalled();
  });

  it('recusa estornar o marco e o repasse de uma CCI de outra gestora', async () => {
    credits.creditById.mockResolvedValue(CREDIT_B);
    decisions.findExecutionEvent.mockResolvedValue({ id: 'e1', instrumentId: 'i2' });
    decisions.findTransfer.mockResolvedValue({ id: 't1', instrumentId: 'i2' });

    await refused(creditDecisionService.assertStageEventInScope('e1', A));
    await refused(creditDecisionService.assertTransferInScope('t1', A));

    decisions.findExecutionEvent.mockResolvedValue(null);
    await creditDecisionService.assertStageEventInScope('nada', A);
    await creditDecisionService.assertStageEventInScope('e1', ALL);
  });
});

describe('série de inadimplência por gestora', () => {
  const fact = (instrumentId: string, vehicle: string | null) => ({
    instrumentId,
    vehicle,
    dataBase: '2026-11-30',
    balance: 1000,
    daysPastDue: 0,
    overdueAmount: null,
  });

  beforeEach(() => {
    credits.seriesFacts.mockResolvedValue([
      fact('i1', 'FIDC A'),
      fact('i2', 'FIDC B'),
      fact('i3', 'FIDC C'),
      fact('i4', null),
    ]);
  });

  it('traz só os veículos dos fundos da gestora, e a carteira só deles', async () => {
    const series = await creditReadService.series(KNOWN_AT, A);

    expect(series.vehicles.map((v) => v.vehicle)).toEqual(['FIDC A']);
    expect(series.all.points[0]?.count).toBe(1);
  });

  it('"todas" traz a carteira inteira', async () => {
    const series = await creditReadService.series(KNOWN_AT, ALL);

    expect(series.vehicles).toHaveLength(3);
    expect(series.all.points[0]?.count).toBe(4);
  });
});

describe('motor de crédito por gestora', () => {
  const run = {
    id: 'r1',
    knownAt: KNOWN_AT.toISOString(),
    summary: { dataBase: '2026-11-30' },
    results: [{ instrumentId: 'i1' }, { instrumentId: 'i2' }],
  };

  beforeEach(() => {
    runs.latestRun.mockResolvedValue(run);
    credits.listCredits.mockResolvedValue([CREDIT_A, CREDIT_B]);
  });

  it('a execução da casa inteira só é disparada por quem vê todas', async () => {
    await refused(creditAssessmentService.run('u', {}, KNOWN_AT, A));
    expect(runs.activeMethodology).not.toHaveBeenCalled();
  });

  it('a última execução traz só as CCIs da gestora e não traz o resumo da casa', async () => {
    const latest = await creditAssessmentService.latestInScope(A);

    expect(latest?.results.map((r) => r.instrumentId)).toEqual(['i1']);
    expect(latest?.summary).toBeNull();
  });

  it('"todas" recebe a execução inteira, com o resumo', async () => {
    const latest = await creditAssessmentService.latestInScope(ALL);

    expect(latest?.results).toHaveLength(2);
    expect(latest?.summary).toEqual(run.summary);
  });

  it('o histórico de execuções (resumos da casa) não vai a quem não vê todas', async () => {
    runs.listRuns.mockResolvedValue([run]);

    await expect(creditAssessmentService.list(30, A)).resolves.toEqual([]);
    await expect(creditAssessmentService.list(30, ALL)).resolves.toHaveLength(1);
  });
});
