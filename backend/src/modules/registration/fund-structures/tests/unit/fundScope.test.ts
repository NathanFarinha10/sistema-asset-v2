import { beforeEach, describe, expect, it, vi } from 'vitest';

const read = vi.hoisted(() => ({
  fundReadRepository: {
    listAsOf: vi.fn(),
    findAsOf: vi.fn(),
    accounts: vi.fn(),
    userById: vi.fn(),
    selectableUsers: vi.fn(),
  },
}));
vi.mock('../../repositories/fundReadRepository', () => read);

const owners = vi.hoisted(() => ({ fundIdOf: vi.fn() }));
vi.mock('../../repositories/scopeRepository', () => owners);

// O escopo por gestora lê o banco; o teste o troca por uma versão em memória.
const scopeDb = vi.hoisted(() => ({
  fundIdsInScope: vi.fn(),
  assertFundsInScope: vi.fn(),
}));
vi.mock('@shared/database/managerScope', () => scopeDb);

import type { ManagerScope } from '@shared/domain/managerScope';
import { AppError } from '@shared/errors';

import type { FundSnapshot } from '../../repositories/fundReadRepository';
import { fundScopeService } from '../../services/fundScopeService';
import { fundService } from '../../services/fundService';
import {
  MANAGER_NOT_YOURS_MESSAGE,
  MANAGER_REQUIRED_MESSAGE,
  managerChoiceProblem,
} from '../../utils/managerChoice';

const NOW = new Date('2026-12-16T15:00:00.000Z');
const ASSET = '11111111000111';
const OTHER = '22222222000122';

const MEMBER: ManagerScope = { userId: 'u1', all: false, managerCnpjs: [ASSET] };
const ALL: ManagerScope = { userId: 'u2', all: true, managerCnpjs: [] };
const NOBODY: ManagerScope = { userId: 'u3', all: false, managerCnpjs: [] };

const fund = (id: string, managerCnpj: string | null) =>
  ({
    id,
    cnpj: id.padEnd(14, '0'),
    name: `Fundo ${id}`,
    anbimaTypeCode: '1353',
    managerCnpj,
    labels: [],
    classes: [],
  }) as unknown as FundSnapshot;

async function code(promise: Promise<unknown>): Promise<string | undefined> {
  try {
    await promise;
  } catch (error) {
    return (error as { code?: string }).code;
  }
  return undefined;
}

function thrown(run: () => unknown): AppError | undefined {
  try {
    run();
  } catch (error) {
    return error as AppError;
  }
  return undefined;
}

beforeEach(() => {
  Object.values(read.fundReadRepository).forEach((fn) => fn.mockReset());
  owners.fundIdOf.mockReset();
  scopeDb.fundIdsInScope.mockReset();
  scopeDb.assertFundsInScope.mockReset();
  read.fundReadRepository.listAsOf.mockResolvedValue([
    fund('a1', ASSET),
    fund('b2', OTHER),
    fund('c3', null),
  ]);
});

describe('lista de fundos por gestora', () => {
  it('quem vê todas recebe todos os fundos', async () => {
    scopeDb.fundIdsInScope.mockResolvedValue(null);
    const result = await fundService.list({}, NOW, ALL);
    expect(result.items.map((f) => f.id).sort()).toEqual(['a1', 'b2', 'c3']);
  });

  it('o membro só recebe os fundos da sua gestora; o fundo de fora some, sem erro', async () => {
    scopeDb.fundIdsInScope.mockResolvedValue(new Set(['a1']));
    const result = await fundService.list({}, NOW, MEMBER);
    expect(result.items.map((f) => f.id)).toEqual(['a1']);
  });

  it('quem não tem vínculo nenhum não vê fundo nenhum, nem o sem gestora', async () => {
    scopeDb.fundIdsInScope.mockResolvedValue(new Set());
    const result = await fundService.list({}, NOW, NOBODY);
    expect(result.items).toEqual([]);
    expect(result.issueCounts.com_pendencia).toBe(0);
  });
});

describe('recurso de um fundo (subclasse, taxa, prestador, documento)', () => {
  it('quem vê todas passa sem nem resolver o fundo', async () => {
    await fundScopeService.assertOwned(ALL, 'class', 'k1');
    expect(owners.fundIdOf).not.toHaveBeenCalled();
  });

  it('resolve o fundo dono e confere o escopo', async () => {
    owners.fundIdOf.mockResolvedValue('b2');
    await fundScopeService.assertOwned(MEMBER, 'fee', 'k1');
    expect(owners.fundIdOf).toHaveBeenCalledWith('fee', 'k1');
    expect(scopeDb.assertFundsInScope).toHaveBeenCalledWith(MEMBER, ['b2']);
  });

  it('o fundo de fora recusa com FORA_DA_GESTORA', async () => {
    owners.fundIdOf.mockResolvedValue('b2');
    scopeDb.assertFundsInScope.mockRejectedValue(
      new AppError('fora', 403, { code: 'FORA_DA_GESTORA' }),
    );
    expect(await code(fundScopeService.assertOwned(MEMBER, 'document', 'k1'))).toBe(
      'FORA_DA_GESTORA',
    );
  });

  it('recurso inexistente passa: a rota responde o 404 de sempre', async () => {
    owners.fundIdOf.mockResolvedValue(null);
    await fundScopeService.assertOwned(MEMBER, 'provider', 'k1');
    expect(scopeDb.assertFundsInScope).not.toHaveBeenCalled();
  });
});

describe('a gestora escolhida na ficha do fundo', () => {
  it('quem vê todas escolhe qualquer gestora, ou nenhuma', () => {
    expect(managerChoiceProblem(ALL, OTHER)).toBeNull();
    expect(managerChoiceProblem(ALL, null)).toBeNull();
  });

  it('o membro só põe o fundo numa gestora de que faz parte', () => {
    expect(managerChoiceProblem(MEMBER, ASSET)).toBeNull();
    expect(managerChoiceProblem(MEMBER, OTHER)).toBe(MANAGER_NOT_YOURS_MESSAGE);
  });

  it('o membro não limpa a gestora: o fundo sumiria para ele', () => {
    expect(managerChoiceProblem(MEMBER, null)).toBe(MANAGER_REQUIRED_MESSAGE);
  });

  it('recusa com 403 FORA_DA_GESTORA', () => {
    const refusal = thrown(() => fundScopeService.assertManagerChoice(MEMBER, OTHER));
    expect(refusal?.statusCode).toBe(403);
    expect(refusal?.code).toBe('FORA_DA_GESTORA');
  });

  it('ausente não mexe na gestora, e a gestora do membro passa', () => {
    expect(thrown(() => fundScopeService.assertManagerChoice(MEMBER, undefined))).toBeUndefined();
    expect(thrown(() => fundScopeService.assertManagerChoice(MEMBER, ASSET))).toBeUndefined();
  });
});
