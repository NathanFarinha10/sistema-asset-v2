import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ManagerScope } from '@shared/domain/managerScope';

import { priceService } from '../../services/priceService';

/** Fundos do teste e a gestora (CNPJ) de cada um; `fx` não tem gestora conhecida. */
const FUNDS = vi.hoisted(() => {
  const funds: Record<string, string | null> = {
    fa: '11111111000111',
    fb: '22222222000122',
    fx: null,
  };
  return funds;
});

const repository = vi.hoisted(() => ({
  latestPortfolios: vi.fn(),
  classes: vi.fn(),
  instrumentInfos: vi.fn(),
  houseFundInstruments: vi.fn(),
  observations: vi.fn(),
  instrumentExists: vi.fn(),
  listManual: vi.fn(),
  userNames: vi.fn(),
}));

const approvals = vi.hoisted(() => ({
  openApprovalRequest: vi.fn(),
  pendingApprovalKeys: vi.fn(),
}));

vi.mock('@shared/database/managerScope', async () => {
  const inScope = (scope: ManagerScope, fundId: string) => {
    const manager = FUNDS[fundId];
    return scope.all || (manager !== null && scope.managerCnpjs.includes(manager));
  };
  return {
    fundIdsInScope: async (scope: ManagerScope) =>
      scope.all ? null : new Set(Object.keys(FUNDS).filter((id) => inScope(scope, id))),
  };
});
vi.mock('@shared/database/approvalRequests', () => approvals);
vi.mock('../../repositories/priceRepository', () => repository);

const scopeOf = (...managerCnpjs: string[]): ManagerScope => ({
  userId: 'u',
  all: false,
  managerCnpjs,
});
const ALL: ManagerScope = { userId: 'adm', all: true, managerCnpjs: [] };
const A = scopeOf('11111111000111');
const DAY = '2026-12-16';
const NOW = new Date('2026-12-16T15:00:00.000Z');

const portfolio = (classId: string, instrumentId: string, marketValue: number) => ({
  classId,
  lines: [{ instrumentId, marketValue }],
});
const label = (classId: string, fundId: string) => ({
  classId,
  fundId,
  fundName: `Fundo ${fundId}`,
  className: 'Sênior',
});
const observation = (classId: string | null, ref: string | null) => ({
  instrumentId: 'i1',
  date: DAY,
  source: 'xml_anbima',
  price: 10,
  ref,
  classId,
});

beforeEach(() => {
  vi.resetAllMocks();
  approvals.pendingApprovalKeys.mockResolvedValue(new Map());
  repository.classes.mockResolvedValue([label('ca', 'fa'), label('cb', 'fb')]);
  repository.instrumentInfos.mockResolvedValue(new Map());
  repository.houseFundInstruments.mockResolvedValue(new Set());
  repository.observations.mockResolvedValue([]);
  repository.instrumentExists.mockResolvedValue(true);
  repository.listManual.mockResolvedValue([]);
  repository.userNames.mockResolvedValue(new Map());
});

describe('painel de preços por gestora', () => {
  beforeEach(() => {
    repository.latestPortfolios.mockResolvedValue([
      portfolio('ca', 'i1', 100),
      portfolio('cb', 'i1', 900),
      portfolio('cb', 'i2', 50),
    ]);
  });

  it('conta só as carteiras, os ativos e os valores dos fundos da gestora', async () => {
    const view = await priceService.overview(DAY, NOW, A);

    expect(view.portfolios).toBe(1);
    expect(view.totals.assets).toBe(1);
    expect(view.rows.map((r) => r.instrumentId)).toEqual(['i1']);
    expect(view.rows[0]?.value).toBe(100);
    expect(view.rows[0]?.holders.map((h) => h.fundName)).toEqual(['Fundo fa']);
  });

  it('"todas" e a leitura interna somam todos os fundos', async () => {
    const all = await priceService.overview(DAY, NOW, ALL);
    const internal = await priceService.overview(DAY, NOW);

    expect(all.portfolios).toBe(3);
    expect(all.totals.assets).toBe(2);
    expect(all.rows.find((r) => r.instrumentId === 'i1')?.value).toBe(1000);
    expect(internal.portfolios).toBe(3);
  });

  it('quem não tem gestora não vê carteira nenhuma', async () => {
    const view = await priceService.overview(DAY, NOW, scopeOf());

    expect(view.portfolios).toBe(0);
    expect(view.rows).toEqual([]);
  });
});

describe('ficha de preço do ativo por gestora', () => {
  beforeEach(() => {
    repository.observations.mockResolvedValue([
      observation('ca', 'pos-a'),
      observation('cb', 'pos-b'),
    ]);
  });

  it('mantém o preço e esconde o fundo e a carteira de outra gestora', async () => {
    const detail = await priceService.instrument('i1', DAY, NOW, A);
    const own = detail.observations.find((o) => o.ref === 'pos-a');
    const masked = detail.observations.find((o) => o.ref === null);

    expect(detail.observations).toHaveLength(2);
    expect(own?.fundName).toBe('Fundo fa');
    expect(masked).toMatchObject({ classId: null, fundName: null, className: null, price: 10 });
  });

  it('"todas" vê de onde veio cada preço', async () => {
    const detail = await priceService.instrument('i1', DAY, NOW, ALL);

    expect(detail.observations.map((o) => o.fundName).sort()).toEqual(['Fundo fa', 'Fundo fb']);
  });
});
