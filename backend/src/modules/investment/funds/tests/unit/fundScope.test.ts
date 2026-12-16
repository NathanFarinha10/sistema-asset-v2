import { beforeEach, describe, expect, it, vi } from 'vitest';

const fundRepository = vi.hoisted(() => ({
  funds: vi.fn(),
  latestPositions: vi.fn(),
}));
vi.mock('../../repositories/fundOverviewRepository', () => fundRepository);

const houseRepository = vi.hoisted(() => ({
  points: vi.fn(),
  registry: vi.fn(),
  capturedFlows: vi.fn(),
  classNames: vi.fn(),
}));
vi.mock('../../repositories/houseRepository', () => houseRepository);

// O escopo por gestora lê o banco; o teste o troca por uma versão em memória.
const scopeDb = vi.hoisted(() => ({
  fundIdsInScope: vi.fn(),
  assertFundsInScope: vi.fn(),
}));
vi.mock('@shared/database/managerScope', () => scopeDb);

import type { ManagerScope } from '@shared/domain/managerScope';

import { fundOverviewService } from '../../services/fundOverviewService';
import { houseService } from '../../services/houseService';

const FUND_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const FUND_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const MANAGER_A = '11111111000111';
const MANAGER_B = '22222222000122';
const DATE = '2026-12-10';
const KNOWN_AT = new Date('2026-12-10T12:00:00.000Z');

const SCOPE_A: ManagerScope = { userId: 'u1', all: false, managerCnpjs: [MANAGER_A] };
const SCOPE_ALL: ManagerScope = { userId: 'u2', all: true, managerCnpjs: [] };

const point = (fundId: string, classId: string, netAssets: number, managerCnpj: string) => ({
  positionId: `p-${classId}`,
  fundId,
  classId,
  date: DATE,
  source: 'xml_anbima',
  netAssets,
  quotaValue: 1,
  quotaCount: netAssets,
  managerCnpj,
  managerName: `Gestora ${managerCnpj}`,
  fundTypeCode: null,
  administratorCnpj: null,
  administratorName: null,
});

const registryRow = (name: string, managerCnpj: string) => ({
  name,
  managerCnpj,
  managerName: `Gestora ${managerCnpj}`,
  typeCode: null,
  administratorCnpj: null,
  administratorName: null,
  managementFeePct: null,
  profile: null,
  condominium: null,
});

const fundRow = (id: string, name: string, managerName: string) => ({
  id,
  cnpj: id.slice(0, 14),
  name,
  anbimaTypeCode: null,
  managerName,
  administratorName: null,
  classes: [{ id: `c-${id}`, name: 'Sênior', kind: 'senior', closed: false }],
});

beforeEach(() => {
  vi.resetAllMocks();
  houseRepository.points.mockResolvedValue([
    point(FUND_A, 'class-a', 100, MANAGER_A),
    point(FUND_B, 'class-b', 300, MANAGER_B),
  ]);
  houseRepository.registry.mockResolvedValue(
    new Map([
      [FUND_A, registryRow('Fundo A', MANAGER_A)],
      [FUND_B, registryRow('Fundo B', MANAGER_B)],
    ]),
  );
  houseRepository.capturedFlows.mockResolvedValue([]);
  houseRepository.classNames.mockResolvedValue(
    new Map([
      ['class-a', { name: 'Sênior A', closedOn: null }],
      ['class-b', { name: 'Sênior B', closedOn: null }],
    ]),
  );
  fundRepository.funds.mockResolvedValue([
    fundRow(FUND_A, 'Fundo A', 'Gestora A'),
    fundRow(FUND_B, 'Fundo B', 'Gestora B'),
  ]);
  fundRepository.latestPositions.mockResolvedValue(new Map());
});

describe('lista de fundos (Gestão › Fundos) no escopo por gestora', () => {
  const list = (scope: ManagerScope) =>
    fundOverviewService.list({
      date: DATE,
      asOf: { validAt: new Date(`${DATE}T00:00:00.000Z`), knownAt: KNOWN_AT },
      scope,
    });

  it('o fundo de fora da gestora some da lista, sem erro', async () => {
    scopeDb.fundIdsInScope.mockResolvedValue(new Set([FUND_A]));
    const funds = await list(SCOPE_A);
    expect(funds.map((f) => f.id)).toEqual([FUND_A]);
    // As carteiras só são buscadas para as subclasses do fundo do escopo.
    expect(fundRepository.latestPositions.mock.calls[0][0]).toEqual([`c-${FUND_A}`]);
  });

  it('quem vê todas as gestoras recebe todos os fundos, sem filtro', async () => {
    scopeDb.fundIdsInScope.mockResolvedValue(null);
    const funds = await list(SCOPE_ALL);
    expect(funds.map((f) => f.id)).toEqual([FUND_A, FUND_B]);
  });

  it('sem fundo no escopo, a lista vem vazia', async () => {
    scopeDb.fundIdsInScope.mockResolvedValue(new Set());
    expect(await list(SCOPE_A)).toEqual([]);
  });

  it('a busca só vê dentro do escopo: o nome de um fundo de fora não o traz de volta', async () => {
    scopeDb.fundIdsInScope.mockResolvedValue(new Set([FUND_A]));
    const funds = await fundOverviewService.list({
      date: DATE,
      asOf: { validAt: new Date(`${DATE}T00:00:00.000Z`), knownAt: KNOWN_AT },
      search: 'Fundo B',
      scope: SCOPE_A,
    });
    expect(funds).toEqual([]);
  });
});

describe('Big Numbers da casa no escopo por gestora', () => {
  const overview = (scope: ManagerScope, manager?: string) =>
    houseService.overview({ date: DATE, knownAt: KNOWN_AT, manager, scope });

  it('o AUM, as contagens e as gestoras somam só os fundos do escopo', async () => {
    scopeDb.fundIdsInScope.mockResolvedValue(new Set([FUND_A]));
    const house = await overview(SCOPE_A);
    expect(house?.aum).toBe(100);
    expect(house?.fundCount).toBe(1);
    expect(house?.classCount).toBe(1);
    expect(house?.managers.map((m) => m.cnpj)).toEqual([MANAGER_A]);
    expect(house?.byManager.map((b) => b.key)).toEqual([MANAGER_A]);
    expect(house?.classes.map((c) => c.fundId)).toEqual([FUND_A]);
    expect(house?.funds.map((f) => f.fundId)).toEqual([FUND_A]);
    expect(house?.concentration.funds).toBe(1);
  });

  it('quem vê todas as gestoras soma a casa inteira', async () => {
    scopeDb.fundIdsInScope.mockResolvedValue(null);
    const house = await overview(SCOPE_ALL);
    expect(house?.aum).toBe(400);
    expect(house?.fundCount).toBe(2);
    expect(house?.managers).toHaveLength(2);
  });

  it('filtrar pela gestora de fora não traz os números dela', async () => {
    scopeDb.fundIdsInScope.mockResolvedValue(new Set([FUND_A]));
    const house = await overview(SCOPE_A, MANAGER_B);
    expect(house?.aum ?? 0).toBe(0);
    expect(house?.classes ?? []).toEqual([]);
  });

  it('sem nenhum fundo no escopo, a visão é nula (sem erro)', async () => {
    scopeDb.fundIdsInScope.mockResolvedValue(new Set());
    expect(await overview(SCOPE_A)).toBeNull();
  });

  it('a evolução do AUM também soma só o escopo', async () => {
    scopeDb.fundIdsInScope.mockResolvedValue(new Set([FUND_A]));
    const scoped = await houseService.evolution({
      date: DATE,
      knownAt: KNOWN_AT,
      scope: SCOPE_A,
    });
    expect(scoped?.aum).toBe(100);
    expect(scoped?.managers.map((m) => m.key)).toEqual([MANAGER_A]);

    scopeDb.fundIdsInScope.mockResolvedValue(null);
    const all = await houseService.evolution({ date: DATE, knownAt: KNOWN_AT, scope: SCOPE_ALL });
    expect(all?.aum).toBe(400);
    expect(all?.managers).toHaveLength(2);

    scopeDb.fundIdsInScope.mockResolvedValue(new Set());
    expect(
      await houseService.evolution({ date: DATE, knownAt: KNOWN_AT, scope: SCOPE_A }),
    ).toBeNull();
  });
});
