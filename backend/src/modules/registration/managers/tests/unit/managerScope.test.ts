import { beforeEach, describe, expect, it, vi } from 'vitest';

const repository = vi.hoisted(() => ({
  managerUnits: vi.fn(),
  currentProfiles: vi.fn(),
  openOfficers: vi.fn(),
  activeDocumentValidities: vi.fn(),
  fundsOfManagers: vi.fn(),
}));
vi.mock('../../repositories/managerRepository', () => repository);

const owners = vi.hoisted(() => ({ unitIdOf: vi.fn(), currentCnpjOf: vi.fn() }));
vi.mock('../../repositories/scopeRepository', () => owners);

import type { ManagerScope } from '@shared/domain/managerScope';

import { managerScopeService } from '../../services/managerScopeService';
import { managerService } from '../../services/managerService';
import { MANAGER_OUT_OF_SCOPE_MESSAGE, managersInScope } from '../../utils/managerScope';

const NOW = new Date('2026-12-16T15:00:00.000Z');
const ASSET = '11111111000111';
const OTHER = '22222222000122';

const MEMBER: ManagerScope = { userId: 'u1', all: false, managerCnpjs: [ASSET] };
const ALL: ManagerScope = { userId: 'u2', all: true, managerCnpjs: [] };
const NOBODY: ManagerScope = { userId: 'u3', all: false, managerCnpjs: [] };

const unit = (id: string, cnpj: string | null) => ({
  id,
  slug: `gestora-${id}`,
  name: `Gestora ${id}`,
  cnpj,
});

const UNITS = [unit('a', ASSET), unit('b', OTHER), unit('c', null)];

async function refusal(promise: Promise<unknown>): Promise<{ code?: string; status?: number }> {
  try {
    await promise;
  } catch (error) {
    const { code, statusCode } = error as { code?: string; statusCode?: number };
    return { code, status: statusCode };
  }
  return {};
}

beforeEach(() => {
  Object.values(repository).forEach((fn) => fn.mockReset());
  Object.values(owners).forEach((fn) => fn.mockReset());
  repository.managerUnits.mockResolvedValue(UNITS);
  repository.currentProfiles.mockResolvedValue(new Map());
  repository.openOfficers.mockResolvedValue([]);
  repository.activeDocumentValidities.mockResolvedValue([]);
  repository.fundsOfManagers.mockResolvedValue([]);
});

describe('gestoras no escopo', () => {
  it('quem vê todas recebe todas, inclusive a unidade sem CNPJ', () => {
    expect(managersInScope(UNITS, ALL).map((u) => u.id)).toEqual(['a', 'b', 'c']);
  });

  it('o membro só recebe a gestora de que faz parte', () => {
    expect(managersInScope(UNITS, MEMBER).map((u) => u.id)).toEqual(['a']);
  });

  it('quem não tem vínculo nenhum não recebe nenhuma', () => {
    expect(managersInScope(UNITS, NOBODY)).toEqual([]);
  });
});

describe('lista de gestoras', () => {
  it('traz só as gestoras da pessoa, e a contagem acompanha', async () => {
    const result = await managerService.list({}, MEMBER, NOW);
    expect(result.items.map((m) => m.id)).toEqual(['a']);
    expect(result.total).toBe(1);
    expect(result.totalInSearch).toBe(1);
  });

  it('quem vê todas recebe todas', async () => {
    const result = await managerService.list({}, ALL, NOW);
    expect(result.items.map((m) => m.id).sort()).toEqual(['a', 'b', 'c']);
  });

  it('só consulta os fundos das gestoras do escopo', async () => {
    await managerService.list({}, MEMBER, NOW);
    expect(repository.fundsOfManagers).toHaveBeenCalledWith([ASSET]);
  });
});

describe('ficha, responsável e documento de uma gestora', () => {
  it('quem vê todas passa sem resolver a gestora', async () => {
    await managerScopeService.assertOwned(ALL, 'unit', 'a');
    expect(owners.unitIdOf).not.toHaveBeenCalled();
  });

  it('a gestora do membro passa', async () => {
    owners.unitIdOf.mockResolvedValue('a');
    owners.currentCnpjOf.mockResolvedValue(ASSET);
    expect(await refusal(managerScopeService.assertOwned(MEMBER, 'officer', 'o1'))).toEqual({});
    expect(owners.unitIdOf).toHaveBeenCalledWith('officer', 'o1');
  });

  it('a gestora de fora recusa com 403 FORA_DA_GESTORA', async () => {
    owners.unitIdOf.mockResolvedValue('b');
    owners.currentCnpjOf.mockResolvedValue(OTHER);
    expect(await refusal(managerScopeService.assertOwned(MEMBER, 'unit', 'b'))).toEqual({
      code: 'FORA_DA_GESTORA',
      status: 403,
    });
  });

  it('a unidade sem CNPJ só aparece para quem vê todas', async () => {
    owners.unitIdOf.mockResolvedValue('c');
    owners.currentCnpjOf.mockResolvedValue(null);
    const result = await refusal(managerScopeService.assertOwned(MEMBER, 'document', 'd1'));
    expect(result.code).toBe('FORA_DA_GESTORA');
  });

  it('recurso inexistente passa: a rota responde o 404 de sempre', async () => {
    owners.unitIdOf.mockResolvedValue(null);
    expect(await refusal(managerScopeService.assertOwned(NOBODY, 'unit', 'zz'))).toEqual({});
    expect(owners.currentCnpjOf).not.toHaveBeenCalled();
  });

  it('a mensagem diz que a pessoa não faz parte da gestora', () => {
    expect(MANAGER_OUT_OF_SCOPE_MESSAGE).toContain('não faz parte');
  });
});
