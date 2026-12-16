import { beforeEach, describe, expect, it, vi } from 'vitest';

const owners = vi.hoisted(() => ({ fundIdsOf: vi.fn() }));
vi.mock('../../repositories/scopeRepository', () => owners);

// O escopo por gestora lê o banco; o teste o troca por uma versão em memória.
const scopeDb = vi.hoisted(() => ({ assertFundsInScope: vi.fn() }));
vi.mock('@shared/database/managerScope', () => scopeDb);

import type { ManagerScope } from '@shared/domain/managerScope';
import { AppError } from '@shared/errors';

import { pipelineScopeService } from '../../services/scopeService';

const MEMBER: ManagerScope = { userId: 'u1', all: false, managerCnpjs: ['11111111000111'] };
const ALL: ManagerScope = { userId: 'u2', all: true, managerCnpjs: [] };

async function failure(promise: Promise<unknown>): Promise<string | undefined> {
  try {
    await promise;
  } catch (error) {
    return (error as { code?: string }).code;
  }
  return undefined;
}

beforeEach(() => {
  owners.fundIdsOf.mockReset();
  scopeDb.assertFundsInScope.mockReset();
});

describe('recurso dos funis de Oportunidades', () => {
  it('quem vê todas passa sem resolver o fundo', async () => {
    await pipelineScopeService.assertOwned(ALL, 'opportunity', 'o1');
    expect(owners.fundIdsOf).not.toHaveBeenCalled();
    expect(scopeDb.assertFundsInScope).not.toHaveBeenCalled();
  });

  it('confere todos os fundos a que o recurso aponta (o próprio e o da oportunidade)', async () => {
    owners.fundIdsOf.mockResolvedValue(['f1', 'f2']);
    await pipelineScopeService.assertOwned(MEMBER, 'structuring', 's1');
    expect(owners.fundIdsOf).toHaveBeenCalledWith('structuring', 's1');
    expect(scopeDb.assertFundsInScope).toHaveBeenCalledWith(MEMBER, ['f1', 'f2']);
  });

  it('o recurso de um fundo de fora recusa com FORA_DA_GESTORA', async () => {
    owners.fundIdsOf.mockResolvedValue(['f9']);
    scopeDb.assertFundsInScope.mockRejectedValue(
      new AppError('fora', 403, { code: 'FORA_DA_GESTORA' }),
    );
    expect(await failure(pipelineScopeService.assertOwned(MEMBER, 'target', 't1'))).toBe(
      'FORA_DA_GESTORA',
    );
  });

  it('o recurso sem fundo (pré-fundo) segue a todos: nada a conferir', async () => {
    owners.fundIdsOf.mockResolvedValue([]);
    await pipelineScopeService.assertOwned(MEMBER, 'opportunity', 'o1');
    expect(scopeDb.assertFundsInScope).toHaveBeenCalledWith(MEMBER, []);
  });
});
