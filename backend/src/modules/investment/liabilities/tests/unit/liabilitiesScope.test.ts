import { beforeEach, describe, expect, it, vi } from 'vitest';

const repository = vi.hoisted(() => ({
  classes: vi.fn(),
  latestPortfolios: vi.fn(),
  shareholderRoles: vi.fn(),
  findRole: vi.fn(),
  people: vi.fn(),
  userNames: vi.fn(),
  movementsOf: vi.fn(),
  findMovement: vi.fn(),
  createMovement: vi.fn(),
  annulMovement: vi.fn(),
}));
vi.mock('../../repositories/liabilitiesRepository', () => repository);

// O escopo por gestora lê o banco; o teste o troca por uma versão em memória.
const scopeDb = vi.hoisted(() => ({
  fundIdsInScope: vi.fn(),
  assertFundsInScope: vi.fn(),
}));
vi.mock('@shared/database/managerScope', () => scopeDb);

import type { ManagerScope } from '@shared/domain/managerScope';
import { AppError } from '@shared/errors';

import { liabilitiesService } from '../../services/liabilitiesService';

const FUND_A = 'fundo-a';
const FUND_B = 'fundo-b';
const NOW = new Date('2026-12-16T15:00:00.000Z');
const SCOPE_A: ManagerScope = { userId: 'u1', all: false, managerCnpjs: ['11111111000111'] };
const SCOPE_ALL: ManagerScope = { userId: 'u2', all: true, managerCnpjs: [] };

const classRow = (classId: string, fundId: string) => ({
  classId,
  className: `Sênior ${classId}`,
  fundId,
  fundName: `Fundo ${fundId}`,
});

const portfolio = (quotaCount: number) => ({
  date: '2026-12-10',
  source: 'xml_anbima',
  quotaCount,
  quotaValue: 1,
  netAssets: quotaCount,
});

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
  // Só o fundo de fora é recusado, como a guarda do banco faria.
  scopeDb.assertFundsInScope.mockImplementation(async (_scope: unknown, ids: readonly string[]) => {
    if (ids.includes(FUND_B)) {
      throw new AppError('Este fundo é de outra gestora.', 403, { code: 'FORA_DA_GESTORA' });
    }
  });
  scopeDb.fundIdsInScope.mockResolvedValue(new Set([FUND_A]));
  repository.classes.mockResolvedValue([classRow('class-a', FUND_A), classRow('class-b', FUND_B)]);
  repository.latestPortfolios.mockResolvedValue(
    new Map([
      ['class-a', portfolio(100)],
      ['class-b', portfolio(300)],
    ]),
  );
  repository.shareholderRoles.mockResolvedValue([]);
  repository.movementsOf.mockResolvedValue([]);
  repository.people.mockResolvedValue(new Map());
  repository.userNames.mockResolvedValue(new Map());
});

describe('passivo no escopo por gestora', () => {
  it('o quadro traz só as subclasses dos fundos do escopo, e as movimentações só delas', async () => {
    const { rows } = await liabilitiesService.overview(SCOPE_A, '2026-12-10', NOW);
    expect(rows.map((r) => r.cls.classId)).toEqual(['class-a']);
    expect(repository.movementsOf).toHaveBeenCalledWith({ classIds: ['class-a'] });
  });

  it('quem vê todas as gestoras recebe o quadro inteiro, sem filtro', async () => {
    scopeDb.fundIdsInScope.mockResolvedValue(null);
    const { rows } = await liabilitiesService.overview(SCOPE_ALL, '2026-12-10', NOW);
    expect(rows.map((r) => r.cls.classId)).toEqual(['class-a', 'class-b']);
  });

  it('a subclasse de fundo de fora é recusada (403); a do escopo é lida; a que não existe é 404', async () => {
    const detail = (classId: string, scope = SCOPE_A) =>
      liabilitiesService.classDetail(scope, classId, '2026-12-10', false, NOW);
    expect(await code(detail('class-b'))).toBe('FORA_DA_GESTORA');
    expect((await detail('class-a')).cls.classId).toBe('class-a');
    expect(await code(detail('class-x'))).toBe('CLASSE_NAO_ENCONTRADA');
  });

  it('lançar movimentação com papel de cotista de fundo de fora é recusado e nada é gravado', async () => {
    repository.findRole.mockResolvedValue({
      id: 'role-1',
      role: 'cotista',
      classId: 'class-b',
      fundId: FUND_B,
      validFrom: new Date('2026-01-01T00:00:00.000Z'),
      validTo: null,
    });
    const input = {
      roleId: 'role-1',
      kind: 'aplicacao' as const,
      quotationDate: '2026-12-10',
      settlementDate: null,
      quotas: 10,
      amount: 10,
      quotaValue: 1,
      note: null,
    };
    expect(await code(liabilitiesService.createMovement(SCOPE_A, input, 'u1', NOW))).toBe(
      'FORA_DA_GESTORA',
    );
    expect(repository.createMovement).not.toHaveBeenCalled();
  });

  it('anular a movimentação de fundo de fora é recusado; a do escopo é anulada', async () => {
    repository.findMovement.mockResolvedValue({
      id: 'mov-1',
      fundId: FUND_B,
      personRoleId: 'role-1',
      annulledAt: null,
    });
    expect(await code(liabilitiesService.annulMovement(SCOPE_A, 'mov-1', 'Erro', 'u1', NOW))).toBe(
      'FORA_DA_GESTORA',
    );
    expect(repository.annulMovement).not.toHaveBeenCalled();

    repository.findMovement.mockResolvedValue({
      id: 'mov-2',
      fundId: FUND_A,
      personRoleId: 'role-1',
      annulledAt: null,
    });
    await liabilitiesService.annulMovement(SCOPE_A, 'mov-2', 'Erro', 'u1', NOW);
    expect(repository.annulMovement).toHaveBeenCalledTimes(1);
  });

  it('a movimentação que não existe segue sendo 404, não 403', async () => {
    repository.findMovement.mockResolvedValue(null);
    expect(await code(liabilitiesService.annulMovement(SCOPE_A, 'mov-x', 'Erro', 'u1', NOW))).toBe(
      'MOVIMENTACAO_NAO_ENCONTRADA',
    );
  });
});
