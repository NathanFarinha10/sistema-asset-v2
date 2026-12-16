import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ManagerScope } from '@shared/domain/managerScope';

import { quotaEventService } from '../../services/quotaEventService';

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
  classes: vi.fn(),
  portfolioCounts: vi.fn(),
  events: vi.fn(),
  quotaSeries: vi.fn(),
  findEvent: vi.fn(),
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
vi.mock('@shared/database/approvalRequests', () => ({
  openApprovalRequest: vi.fn(),
  pendingApprovalKeys: vi.fn(async () => new Map()),
}));
vi.mock('../../repositories/quotaEventRepository', () => repository);

const scopeOf = (...managerCnpjs: string[]): ManagerScope => ({
  userId: 'u',
  all: false,
  managerCnpjs,
});
const ALL: ManagerScope = { userId: 'adm', all: true, managerCnpjs: [] };
const A = scopeOf('11111111000111');
const OUT = { code: 'FORA_DA_GESTORA', statusCode: 403 };
const refused = (promise: Promise<unknown>) => expect(promise).rejects.toMatchObject(OUT);

const label = (classId: string, fundId: string) => ({
  classId,
  fundId,
  fundName: `Fundo ${fundId}`,
  className: 'Sênior',
});

beforeEach(() => {
  vi.resetAllMocks();
  repository.classes.mockResolvedValue([label('ca', 'fa'), label('cb', 'fb')]);
  const counts = new Map<string, number>().set('ca', 1).set('cb', 1);
  repository.portfolioCounts.mockResolvedValue(counts);
  repository.events.mockResolvedValue([]);
  repository.quotaSeries.mockResolvedValue([]);
});

describe('eventos de cota por gestora', () => {
  it('o panorama traz só as subclasses dos fundos da gestora', async () => {
    const rows = await quotaEventService.overview(A);

    expect(rows.map((r) => r.classId)).toEqual(['ca']);
  });

  it('"todas" e a leitura interna não filtram', async () => {
    const all = await quotaEventService.overview(ALL);
    const internal = await quotaEventService.overview();

    expect(all.map((r) => r.classId)).toEqual(['ca', 'cb']);
    expect(internal).toHaveLength(2);
  });

  it('recusa abrir, conferir e pedir evento numa subclasse de outra gestora', async () => {
    await refused(quotaEventService.classDetail('cb', A));
    await refused(quotaEventService.preview('cb', 'rendimento', '', A));
    await refused(quotaEventService.request('cb', 'rendimento', [], null, 'Motivo', 'u', A));
  });

  it('a subclasse que não existe segue com o 404', async () => {
    const read = quotaEventService.classDetail('nada', A);

    await expect(read).rejects.toMatchObject({ statusCode: 404 });
  });

  it('recusa anular e editar o evento de um fundo de outra gestora', async () => {
    repository.findEvent.mockResolvedValue({
      id: 'e1',
      fundId: 'fb',
      classId: 'cb',
      kind: 'rendimento',
      date: '2026-11-30',
      annulledAt: null,
    });

    await refused(quotaEventService.requestAnnulment('e1', 'Motivo', 'u', A));
    await refused(quotaEventService.requestEdit('e1', {}, null, 'Motivo', 'u', A));
  });
});
