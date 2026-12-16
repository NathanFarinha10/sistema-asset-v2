import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ManagerScope } from '@shared/domain/managerScope';

import { realEstateService } from '../../services/realEstateService';
import { holderFundOf } from '../../utils/propertyHolder';
import type { PropertyEntry, PropertyInput } from '../../utils/realEstateView';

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
  realEstateProperties: vi.fn(),
  propertyEntries: vi.fn(),
  propertyName: vi.fn(),
  eventsOf: vi.fn(),
  fundNames: vi.fn(),
  proposalOwner: vi.fn(),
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
vi.mock('@shared/database/approvalRequests', () => ({ openApprovalRequest: vi.fn() }));
vi.mock('../../repositories/realEstateRepository', () => repository);

const scopeOf = (...managerCnpjs: string[]): ManagerScope => ({
  userId: 'u',
  all: false,
  managerCnpjs,
});
const ALL: ManagerScope = { userId: 'adm', all: true, managerCnpjs: [] };
const A = scopeOf('11111111000111');
const OUT = { code: 'FORA_DA_GESTORA', statusCode: 403 };
const refused = (promise: Promise<unknown>) => expect(promise).rejects.toMatchObject(OUT);
const NOW = new Date('2026-12-16T15:00:00.000Z');

const property = (instrumentId: string, development: string): PropertyInput => ({
  instrumentId,
  name: `Imóvel ${instrumentId}`,
  development,
  tower: null,
  unit: null,
  registration: null,
  registry: null,
});

const entry = (
  instrumentId: string,
  fundId: string,
  date: string,
  over: Partial<PropertyEntry> = {},
): PropertyEntry => ({
  instrumentId,
  fundId,
  classId: `c-${fundId}`,
  date,
  value: 100,
  exposure: 'propria',
  ...over,
});

const ENTRIES = [entry('pa', 'fa', '2026-11-30'), entry('pb', 'fb', '2026-11-30')];

describe('o fundo que tem o imóvel', () => {
  it('é o da última aparição própria na carteira', () => {
    const entries = [entry('p', 'fa', '2025-01-31'), entry('p', 'fb', '2026-06-30')];

    expect(holderFundOf(entries)).toBe('fb');
  });

  it('ignora a participação intra-fundo', () => {
    const entries = [
      entry('p', 'fa', '2025-01-31'),
      entry('p', 'fb', '2026-06-30', { exposure: 'participacao' }),
    ];

    expect(holderFundOf(entries)).toBe('fa');
  });

  it('é nulo para o imóvel que nunca esteve numa carteira', () => {
    expect(holderFundOf([])).toBeNull();
  });
});

describe('imóveis por gestora', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    repository.realEstateProperties.mockResolvedValue([
      property('pa', 'Bella'),
      property('pb', 'Brookfield'),
      property('pn', 'Sem carteira'),
    ]);
    const classLatest = new Map<string, string>();
    classLatest.set('c-fa', '2026-11-30');
    classLatest.set('c-fb', '2026-11-30');
    repository.propertyEntries.mockImplementation(async (ids: string[]) => ({
      entries: ENTRIES.filter((e) => ids.includes(e.instrumentId)),
      classLatest,
    }));
    repository.eventsOf.mockResolvedValue([]);
    repository.fundNames.mockResolvedValue({ funds: new Map() });
  });

  const overview = (scope?: ManagerScope) =>
    realEstateService.overview({
      date: '2026-12-16',
      knownAt: NOW,
      today: '2026-12-16',
      scope,
    });

  it('a visão traz só os imóveis dos fundos da gestora, com os totais só deles', async () => {
    const { view } = await overview(A);

    expect(view.rows.map((r) => r.instrumentId)).toEqual(['pa']);
    expect(view.summary.properties).toBe(1);
    expect(view.developments.map((d) => d.development)).toEqual(['Bella']);
  });

  it('"todas" e a leitura interna veem todos os imóveis, até o sem carteira', async () => {
    const all = await overview(ALL);
    const internal = await overview();

    expect(all.view.rows.map((r) => r.instrumentId).sort()).toEqual(['pa', 'pb', 'pn']);
    expect(all.view.summary.properties).toBe(3);
    expect(internal.view.summary.properties).toBe(3);
  });

  it('recusa o imóvel de um fundo de outra gestora e o que nunca esteve em carteira', async () => {
    repository.propertyName.mockResolvedValue('Imóvel');

    await refused(realEstateService.assertPropertyInScope('pb', A, NOW));
    await refused(realEstateService.assertPropertyInScope('pn', A, NOW));
    await realEstateService.assertPropertyInScope('pa', A, NOW);
  });

  it('o imóvel que não existe no cadastro segue com o 404, e "todas" não confere nada', async () => {
    repository.propertyName.mockResolvedValue(null);
    await realEstateService.assertPropertyInScope('nada', A, NOW);

    repository.propertyEntries.mockClear();
    await realEstateService.assertPropertyInScope('pb', ALL, NOW);
    expect(repository.propertyEntries).not.toHaveBeenCalled();
  });

  it('a proposta e o fato seguem o imóvel a que pertencem', async () => {
    repository.propertyName.mockResolvedValue('Imóvel');
    repository.proposalOwner.mockResolvedValue('pb');
    repository.findEvent.mockResolvedValue({ instrumentId: 'pb' });

    await refused(realEstateService.assertProposalInScope('prop-1', A));
    await refused(realEstateService.assertEventInScope('ev-1', A));

    repository.proposalOwner.mockResolvedValue(null);
    await realEstateService.assertProposalInScope('nada', A);
  });
});
