import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ManagerScope } from '@shared/domain/managerScope';

import { equityReadService } from '../../services/equityReadService';

/** Fundos do teste e a gestora (CNPJ) de cada um; `fx` não tem gestora conhecida. */
const FUNDS = vi.hoisted(() => {
  const funds: Record<string, string | null> = {
    fa: '11111111000111',
    fb: '22222222000122',
    fx: null,
  };
  return funds;
});

const context = vi.hoisted(() => ({
  ownershipsAt: vi.fn(),
  instrumentNames: vi.fn(),
  participationLines: vi.fn(),
  fundNames: vi.fn(),
}));
const data = vi.hoisted(() => ({
  projectsWithData: vi.fn(),
  readProjectData: vi.fn(),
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
vi.mock('../../repositories/equityContextRepository', () => context);
vi.mock('../../repositories/equityDataRepository', () => data);
vi.mock('../../repositories/equityBookRepository', () => ({}));

const scopeOf = (...managerCnpjs: string[]): ManagerScope => ({
  userId: 'u',
  all: false,
  managerCnpjs,
});
const ALL: ManagerScope = { userId: 'adm', all: true, managerCnpjs: [] };
const A = scopeOf('11111111000111');
const KNOWN_AT = new Date('2026-12-16T15:00:00.000Z');

const line = (fundId: string, value: number, latest = true) => ({
  instrumentId: 'hdi',
  fundId,
  classId: `c-${fundId}`,
  date: '2026-11-30',
  latest,
  value,
});

beforeEach(() => {
  vi.resetAllMocks();
  data.projectsWithData.mockResolvedValue([]);
  const ownership = new Map([['spe', [{ instrumentId: 'hdi', name: null, pct: 100 }]]]);
  context.ownershipsAt.mockResolvedValue(ownership);
  const names = new Map<string, string>().set('hdi', 'HDI').set('spe', 'SPE');
  context.instrumentNames.mockResolvedValue(names);
  const funds = new Map<string, string>().set('fa', 'Fundo A').set('fb', 'Fundo B');
  context.fundNames.mockResolvedValue(funds);
  context.participationLines.mockResolvedValue([
    line('fa', 100),
    line('fb', 900),
    line('fb', 5, false),
  ]);
});

describe('Real Estate Equity por gestora', () => {
  it('a participação da carteira soma só os fundos da gestora', async () => {
    const { participation } = await equityReadService.dashboard('2026-12-16', KNOWN_AT, A);

    expect(participation).toHaveLength(1);
    expect(participation[0]?.value).toBe(100);
    expect(participation[0]?.holders.map((h) => h.fundId)).toEqual(['fa']);
  });

  it('"todas" e a leitura interna somam todos os fundos (só a última carteira de cada)', async () => {
    const all = await equityReadService.dashboard('2026-12-16', KNOWN_AT, ALL);
    const internal = await equityReadService.dashboard('2026-12-16', KNOWN_AT);

    expect(all.participation[0]?.value).toBe(1000);
    expect(internal.participation[0]?.holders).toHaveLength(2);
  });

  it('quem não tem gestora não vê participação de fundo nenhum', async () => {
    const { participation } = await equityReadService.dashboard('2026-12-16', KNOWN_AT, scopeOf());

    expect(participation).toEqual([]);
  });
});
