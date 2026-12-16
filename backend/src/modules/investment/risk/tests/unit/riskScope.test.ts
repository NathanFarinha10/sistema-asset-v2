import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ManagerScope } from '@shared/domain/managerScope';

/** O cadastro em memória: de que gestora (CNPJ) é cada fundo. `null` = a ficha não informa. */
const world = vi.hoisted(() => ({ managers: new Map<string, string | null>() }));

const repository = vi.hoisted(() => ({
  funds: vi.fn(),
  lastRuns: vi.fn(),
  lastLiquidityRuns: vi.fn(),
  scenariosAt: vi.fn(),
  assetClassInputs: vi.fn(),
  latestPortfolio: vi.fn(),
  saveRuns: vi.fn(),
}));
vi.mock('../../repositories/riskRepository', () => repository);

vi.mock('@shared/database/managerScope', async () => {
  const domain = await import('@shared/domain/managerScope');
  const allowed = (scope: ManagerScope, fundId: string) =>
    domain.managerInScope(scope, world.managers.get(fundId) ?? null);
  return {
    fundIdsInScope: async (scope: ManagerScope) =>
      scope.all ? null : new Set([...world.managers.keys()].filter((id) => allowed(scope, id))),
  };
});

import { riskService } from '../../services/riskService';

const FUND_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const FUND_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const CLASS_A = 'a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1';
const CLASS_B = 'b1b1b1b1-b1b1-4b1b-8b1b-b1b1b1b1b1b1';
const CNPJ_A = '11111111000111';
const CNPJ_B = '22222222000122';
const SCENARIO = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const NOW = new Date('2026-12-16T15:00:00.000Z');

const scopeOfA: ManagerScope = { userId: 'u1', all: false, managerCnpjs: [CNPJ_A] };
const scopeAll: ManagerScope = { userId: 'u2', all: true, managerCnpjs: [] };
const scopeNone: ManagerScope = { userId: 'u3', all: false, managerCnpjs: [] };

/** A execução gravada do fundo: o resultado do cenário (em crédito) e o PL. */
const run = (pnl: number, netAssets: number) => ({
  netAssets,
  result: {
    stress: [
      {
        cenario_id: SCENARIO,
        resultado: pnl,
        por_classe_ativo: [
          { classe_ativo: 'credito', classe_ativo_nome: 'Crédito', resultado: pnl },
        ],
      },
    ],
  },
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
    { fundId: FUND_A, fundName: 'Fundo A', classes: [{ classId: CLASS_A, className: 'Sênior' }] },
    { fundId: FUND_B, fundName: 'Fundo B', classes: [{ classId: CLASS_B, className: 'Sênior' }] },
  ]);
  repository.lastRuns.mockResolvedValue(
    new Map([
      [FUND_A, run(-100, 1000)],
      [FUND_B, run(-50, 500)],
    ]),
  );
  repository.lastLiquidityRuns.mockResolvedValue(new Map());
  repository.scenariosAt.mockResolvedValue([{ id: SCENARIO, name: 'Crise' }]);
  repository.assetClassInputs.mockResolvedValue({});
  repository.latestPortfolio.mockResolvedValue(null);
  repository.saveRuns.mockResolvedValue(undefined);
});

describe('risco: visão geral por gestora', () => {
  it('só os fundos da gestora, e o total da casa soma só eles', async () => {
    const { rows, house } = await riskService.overview(scopeOfA, NOW);

    expect(fundsOf(rows)).toEqual([FUND_A]);
    expect(house).toHaveLength(1);
    expect(house[0]).toMatchObject({ funds: 1, pnl: -100, netAssets: 1000 });
    const byAssetClass = [{ assetClass: 'credito', name: 'Crédito', value: -100 }];
    expect(house[0].byAssetClass).toEqual(byAssetClass);
  });

  it('quem vê todas as gestoras soma a casa inteira', async () => {
    const { rows, house } = await riskService.overview(scopeAll, NOW);

    expect(fundsOf(rows)).toEqual([FUND_A, FUND_B]);
    expect(house[0]).toMatchObject({ funds: 2, pnl: -150, netAssets: 1500 });
  });

  it('quem não tem vínculo nenhum não vê fundo, e o total zera sem erro', async () => {
    const { rows, house } = await riskService.overview(scopeNone, NOW);

    expect(rows).toEqual([]);
    expect(house[0]).toMatchObject({ funds: 0, pnl: 0, netAssets: 0 });
  });

  it('o cenário de stress é catálogo da casa e continua visível a qualquer escopo', async () => {
    const { house } = await riskService.overview(scopeNone, NOW);

    expect(house.map((h) => h.scenario.id)).toEqual([SCENARIO]);
  });

  it('fundo sem gestora conhecida só entra para quem vê todas', async () => {
    world.managers.set(FUND_B, null);

    const scoped = await riskService.overview(scopeOfA, NOW);
    const all = await riskService.overview(scopeAll, NOW);

    expect(fundsOf(scoped.rows)).toEqual([FUND_A]);
    expect(fundsOf(all.rows)).toEqual([FUND_A, FUND_B]);
  });
});

describe('risco: avaliação por gestora', () => {
  const evaluatedClasses = () => repository.latestPortfolio.mock.calls.map(([classId]) => classId);

  it('a avaliação pedida por uma pessoa cobre só os fundos dela', async () => {
    const result = await riskService.runAll('2026-12-16', 'u1', { scope: scopeOfA }, NOW);

    expect(evaluatedClasses()).toEqual([CLASS_A]);
    expect(result.withoutPortfolio).toBe(1);
  });

  it('quem vê todas avalia todos os fundos', async () => {
    await riskService.runAll('2026-12-16', 'u2', { scope: scopeAll }, NOW);

    expect(evaluatedClasses().sort()).toEqual([CLASS_A, CLASS_B].sort());
  });

  it('pedir o fundo de outra gestora não avalia nada', async () => {
    const options = { fundIds: [FUND_B], scope: scopeOfA };

    const result = await riskService.runAll('2026-12-16', 'u1', options, NOW);

    expect(repository.latestPortfolio).not.toHaveBeenCalled();
    expect(result.withoutPortfolio).toBe(0);
  });

  it('a avaliação disparada pela carteira publicada (sem pessoa) segue a lista do evento', async () => {
    const options = { fundIds: [FUND_B], trigger: 'carteira' };

    await riskService.runAll(null, null, options, NOW);

    expect(evaluatedClasses()).toEqual([CLASS_B]);
  });
});
