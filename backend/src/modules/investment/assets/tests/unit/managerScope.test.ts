import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ManagerScope } from '@shared/domain/managerScope';

import { assetService } from '../../services/assetService';

const mocks = vi.hoisted(() => ({
  latestLines: vi.fn(),
  positionsUpTo: vi.fn(),
  instruments: vi.fn(),
  assetClassInputs: vi.fn(),
  fundAndClassNames: vi.fn(),
  linesOfInstrument: vi.fn(),
  linesOfPositions: vi.fn(),
}));

vi.mock('@shared/database/managerScope', () => ({
  fundIdsInScope: async (scope: ManagerScope) => (scope.all ? null : new Set(['fa'])),
}));
vi.mock('../../repositories/assetRepository', () => mocks);

const SCOPED: ManagerScope = { userId: 'u', all: false, managerCnpjs: ['11111111000111'] };
const ALL: ManagerScope = { userId: 'adm', all: true, managerCnpjs: [] };
const KNOWN = new Date('2026-12-16T12:00:00Z');
const EMPTY = { holdings: [], unmatched: { lines: 0, marketValue: 0, positions: 0 } };
const INSTRUMENTS = new Map([
  ['i1', { id: 'i1', name: 'Ativo', category: 'cri', mold: 'm', issuerCnpj: null }],
]);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.latestLines.mockResolvedValue(EMPTY);
  mocks.positionsUpTo.mockResolvedValue([]);
  mocks.instruments.mockResolvedValue(new Map());
  mocks.assetClassInputs.mockResolvedValue({
    categoryDefault: new Map(),
    assetClassException: new Map(),
    parentOf: new Map(),
    nodeName: new Map(),
  });
  mocks.fundAndClassNames.mockResolvedValue({ funds: new Map(), classes: new Map() });
  mocks.linesOfInstrument.mockResolvedValue([]);
  mocks.linesOfPositions.mockResolvedValue([]);
});

describe('escopo por gestora: ativos e classes de ativo', () => {
  it('a lista de ativos só lê as carteiras dos fundos do escopo', async () => {
    await assetService.list({ date: '2026-12-15', knownAt: KNOWN, scope: SCOPED });
    expect(mocks.latestLines).toHaveBeenCalledWith('2026-12-15', KNOWN, undefined, ['fa']);
  });

  it('quem vê todas não filtra a lista de ativos', async () => {
    await assetService.list({ date: '2026-12-15', knownAt: KNOWN, scope: ALL });
    expect(mocks.latestLines).toHaveBeenCalledWith('2026-12-15', KNOWN, undefined, undefined);
  });

  it('a ficha do ativo mostra só os detentores dos fundos do escopo', async () => {
    mocks.instruments.mockResolvedValue(INSTRUMENTS);
    await assetService.detail({
      instrumentId: 'i1',
      date: '2026-12-15',
      knownAt: KNOWN,
      scope: SCOPED,
    });
    expect(mocks.latestLines).toHaveBeenCalledWith('2026-12-15', KNOWN, 'i1', ['fa']);
  });

  it('o ativo que não existe no cadastro continua sendo 404', async () => {
    await expect(
      assetService.detail({
        instrumentId: 'nao',
        date: '2026-12-15',
        knownAt: KNOWN,
        scope: SCOPED,
      }),
    ).rejects.toMatchObject({ statusCode: 404, code: 'ATIVO_NAO_ENCONTRADO' });
  });

  it('a exposição por classe recorta os fundos pedidos pelo escopo', async () => {
    await assetService.byAssetClass({
      date: '2026-12-15',
      knownAt: KNOWN,
      fundIds: ['fa', 'fb'],
      scope: SCOPED,
    });
    expect(mocks.latestLines).toHaveBeenCalledWith('2026-12-15', KNOWN, undefined, ['fa']);
  });

  it('a exposição por classe sem recorte pedido usa o escopo, e para quem vê todas usa a casa', async () => {
    await assetService.byAssetClass({ date: '2026-12-15', knownAt: KNOWN, scope: SCOPED });
    expect(mocks.latestLines).toHaveBeenLastCalledWith('2026-12-15', KNOWN, undefined, ['fa']);
    await assetService.byAssetClass({ date: '2026-12-15', knownAt: KNOWN, scope: ALL });
    expect(mocks.latestLines).toHaveBeenLastCalledWith('2026-12-15', KNOWN, undefined, undefined);
  });

  it('a evolução por classe e a do ativo só leem as carteiras dos fundos do escopo', async () => {
    await assetService.classEvolution({ date: '2026-12-15', knownAt: KNOWN, scope: SCOPED });
    expect(mocks.positionsUpTo).toHaveBeenLastCalledWith('2026-12-15', KNOWN, ['fa']);
    mocks.instruments.mockResolvedValue(INSTRUMENTS);
    await assetService.evolution({
      instrumentId: 'i1',
      date: '2026-12-15',
      knownAt: KNOWN,
      scope: SCOPED,
    });
    expect(mocks.positionsUpTo).toHaveBeenLastCalledWith('2026-12-15', KNOWN, ['fa']);
  });
});
