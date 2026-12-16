import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ManagerScope } from '@shared/domain/managerScope';

/** O cadastro em memória: de que gestora (CNPJ) é cada fundo. `null` = a ficha não informa. */
const world = vi.hoisted(() => ({ managers: new Map<string, string | null>() }));

const repository = vi.hoisted(() => ({
  funds: vi.fn(),
  lastRuns: vi.fn(),
  pendingCapitalFlows: vi.fn(),
  profilesAt: vi.fn(),
  currentPolicies: vi.fn(),
  latestPortfolio: vi.fn(),
  listProfiles: vi.fn(),
  instrumentInfos: vi.fn(),
  userNames: vi.fn(),
  saveRuns: vi.fn(),
}));
vi.mock('../../repositories/liquidityRepository', () => repository);

vi.mock('@shared/database/managerScope', async () => {
  const domain = await import('@shared/domain/managerScope');
  const allowed = (scope: ManagerScope, fundId: string) =>
    domain.managerInScope(scope, world.managers.get(fundId) ?? null);
  return {
    fundIdsInScope: async (scope: ManagerScope) =>
      scope.all ? null : new Set([...world.managers.keys()].filter((id) => allowed(scope, id))),
  };
});

import { liquidityService } from '../../services/liquidityService';

const FUND_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const FUND_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const CLASS_A = 'a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1';
const CLASS_B = 'b1b1b1b1-b1b1-4b1b-8b1b-b1b1b1b1b1b1';
const CNPJ_A = '11111111000111';
const CNPJ_B = '22222222000122';
const INSTRUMENT_A = 'ia000000-0000-4000-8000-000000000001';
const INSTRUMENT_B = 'ib000000-0000-4000-8000-000000000002';
const INSTRUMENT_SHARED = 'is000000-0000-4000-8000-000000000003';
const NOW = new Date('2026-12-16T15:00:00.000Z');

const scopeOfA: ManagerScope = { userId: 'u1', all: false, managerCnpjs: [CNPJ_A] };
const scopeAll: ManagerScope = { userId: 'u2', all: true, managerCnpjs: [] };
const scopeNone: ManagerScope = { userId: 'u3', all: false, managerCnpjs: [] };

const fundRow = (fundId: string, fundName: string, classId: string) => ({
  fundId,
  fundName,
  condominium: null,
  redemptionQuotaDays: null,
  redemptionSettlementDays: null,
  termsDayCount: null,
  classes: [{ classId, className: 'Sênior' }],
});

const line = (instrumentId: string, marketValue: number) => ({
  block: 'cotas',
  exposure: null,
  instrumentId,
  marketValue,
});

/** Os fundos que as linhas do overview cobrem. */
const fundsOf = (rows: { fund: { fundId: string } }[]) => rows.map((r) => r.fund.fundId);

beforeEach(() => {
  vi.resetAllMocks();
  world.managers = new Map([
    [FUND_A, CNPJ_A],
    [FUND_B, CNPJ_B],
  ]);
  repository.funds.mockResolvedValue([
    fundRow(FUND_A, 'Fundo A', CLASS_A),
    fundRow(FUND_B, 'Fundo B', CLASS_B),
  ]);
  repository.lastRuns.mockResolvedValue(new Map());
  repository.pendingCapitalFlows.mockResolvedValue([]);
  repository.profilesAt.mockResolvedValue(new Map());
  repository.currentPolicies.mockResolvedValue(new Map());
  repository.latestPortfolio.mockResolvedValue(null);
  repository.listProfiles.mockResolvedValue([]);
  repository.instrumentInfos.mockResolvedValue(new Map());
  repository.userNames.mockResolvedValue(new Map());
  repository.saveRuns.mockResolvedValue(undefined);
});

describe('liquidez: visão geral por gestora', () => {
  it('só os fundos da gestora', async () => {
    const rows = await liquidityService.overview(scopeOfA, NOW);

    expect(fundsOf(rows)).toEqual([FUND_A]);
  });

  it('quem vê todas as gestoras recebe todos os fundos', async () => {
    const rows = await liquidityService.overview(scopeAll, NOW);

    expect(fundsOf(rows)).toEqual([FUND_A, FUND_B]);
  });

  it('quem não tem vínculo nenhum não vê fundo: a lista some, sem erro', async () => {
    const rows = await liquidityService.overview(scopeNone, NOW);

    expect(rows).toEqual([]);
  });

  it('fundo sem gestora conhecida só aparece para quem vê todas', async () => {
    world.managers.set(FUND_B, null);

    const scoped = await liquidityService.overview(scopeOfA, NOW);
    const all = await liquidityService.overview(scopeAll, NOW);

    expect(fundsOf(scoped)).toEqual([FUND_A]);
    expect(fundsOf(all)).toEqual([FUND_A, FUND_B]);
  });
});

describe('liquidez: avaliação por gestora', () => {
  const evaluatedClasses = () => repository.latestPortfolio.mock.calls.map(([classId]) => classId);

  it('a avaliação pedida por uma pessoa cobre só os fundos dela', async () => {
    const result = await liquidityService.runAll('2026-12-16', 'u1', { scope: scopeOfA }, NOW);

    expect(evaluatedClasses()).toEqual([CLASS_A]);
    expect(result.withoutPortfolio).toBe(1);
  });

  it('quem vê todas avalia todos os fundos', async () => {
    await liquidityService.runAll('2026-12-16', 'u2', { scope: scopeAll }, NOW);

    expect(evaluatedClasses().sort()).toEqual([CLASS_A, CLASS_B].sort());
  });

  it('pedir o fundo de outra gestora não avalia nada', async () => {
    const options = { fundIds: [FUND_B], scope: scopeOfA };

    const result = await liquidityService.runAll('2026-12-16', 'u1', options, NOW);

    expect(repository.latestPortfolio).not.toHaveBeenCalled();
    expect(result.withoutPortfolio).toBe(0);
  });

  it('a avaliação disparada pela carteira publicada (sem pessoa) segue a lista do evento', async () => {
    const options = { fundIds: [FUND_B], trigger: 'carteira' };

    await liquidityService.runAll(null, null, options, NOW);

    expect(evaluatedClasses()).toEqual([CLASS_B]);
  });
});

describe('liquidez: cotas nas carteiras por gestora', () => {
  beforeEach(() => {
    repository.latestPortfolio.mockImplementation(async (classId: string) => ({
      lines:
        classId === CLASS_A
          ? [line(INSTRUMENT_A, 100), line(INSTRUMENT_SHARED, 50)]
          : [line(INSTRUMENT_B, 30), line(INSTRUMENT_SHARED, 70)],
    }));
    const info = { name: 'Cota', category: 'cota', issuerCnpj: null };
    repository.instrumentInfos.mockResolvedValue(
      new Map([
        [INSTRUMENT_A, info],
        [INSTRUMENT_B, info],
        [INSTRUMENT_SHARED, info],
      ]),
    );
  });

  /** O que a tela lê de cada posição: o instrumento e o valor somado nas carteiras. */
  const summary = (candidates: { instrumento_id: string; valor_nas_carteiras: number }[]) =>
    candidates.map((c) => [c.instrumento_id, c.valor_nas_carteiras]);

  it('só somam as posições dos fundos do escopo', async () => {
    const { candidates } = await liquidityService.profiles(scopeOfA, NOW);

    expect(summary(candidates)).toEqual([
      [INSTRUMENT_A, 100],
      [INSTRUMENT_SHARED, 50],
    ]);
    expect(candidates.flatMap((c) => c.fundos)).toEqual(['Fundo A', 'Fundo A']);
  });

  it('quem vê todas as gestoras vê a soma de todos os fundos', async () => {
    const { candidates } = await liquidityService.profiles(scopeAll, NOW);

    expect(summary(candidates)).toEqual([
      [INSTRUMENT_SHARED, 120],
      [INSTRUMENT_A, 100],
      [INSTRUMENT_B, 30],
    ]);
    expect(candidates[0].fundos).toEqual(['Fundo A', 'Fundo B']);
  });

  it('sem vínculo nenhum não há posição por fundo, mas o perfil do instrumento segue aberto', async () => {
    repository.listProfiles.mockResolvedValue([
      {
        id: 'p1',
        instrumentId: INSTRUMENT_B,
        dailyVolume: null,
        redemptionDays: 5,
        note: 'ajuste',
        source: 'manual',
        validFrom: new Date('2026-01-01T00:00:00.000Z'),
        validTo: null,
        createdBy: null,
        endedBy: null,
      },
    ]);

    const result = await liquidityService.profiles(scopeNone, NOW);

    expect(result.candidates).toEqual([]);
    expect(result.profiles.map((p) => p.id)).toEqual(['p1']);
  });
});
