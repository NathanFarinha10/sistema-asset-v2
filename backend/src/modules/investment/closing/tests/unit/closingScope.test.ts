import { beforeEach, describe, expect, it, vi } from 'vitest';

const repository = vi.hoisted(() => ({
  knownClasses: vi.fn(),
  positionsOfDay: vi.fn(),
  lastSystemDate: vi.fn(),
  settlements: vi.fn(),
  names: vi.fn(),
  controlRuns: vi.fn(),
  fundAgenda: vi.fn(),
  maturities: vi.fn(),
  assetEventPayments: vi.fn(),
  instrumentNames: vi.fn(),
}));
vi.mock('../../repositories/closingRepository', () => repository);

// O escopo por gestora lê o banco; o teste o troca por uma versão em memória.
const scopeDb = vi.hoisted(() => ({
  fundIdsInScope: vi.fn(),
  assertFundsInScope: vi.fn(),
}));
vi.mock('@shared/database/managerScope', () => scopeDb);

import type { ManagerScope } from '@shared/domain/managerScope';

import { closingService } from '../../services/closingService';

const FUND_A = 'fundo-a';
const FUND_B = 'fundo-b';
const DATE = '2026-12-10';
const SCOPE_A: ManagerScope = { userId: 'u1', all: false, managerCnpjs: ['11111111000111'] };
const SCOPE_ALL: ManagerScope = { userId: 'u2', all: true, managerCnpjs: [] };

const dayPosition = (fundId: string, classId: string, netAssets: number) => ({
  id: `p-${classId}`,
  fundId,
  classId,
  source: 'xml_anbima',
  reconstruction: false,
  netAssets,
  quotaValue: 1,
  reconciled: true,
  status: 'publicada',
  fileName: `${classId}.xml`,
  receivedAt: new Date('2026-12-10T10:00:00.000Z'),
});

const settlement = (id: string, fundId: string, classId: string) => ({
  id,
  fundId,
  classId,
  kind: 'compra',
  tradeDate: '2026-12-09',
  description: 'Compra',
  cash: -10,
});

beforeEach(() => {
  vi.resetAllMocks();
  repository.knownClasses.mockResolvedValue([
    { fundId: FUND_A, classId: 'class-a', lastDate: DATE },
    { fundId: FUND_B, classId: 'class-b', lastDate: DATE },
  ]);
  repository.positionsOfDay.mockResolvedValue([
    dayPosition(FUND_A, 'class-a', 100),
    dayPosition(FUND_B, 'class-b', 300),
  ]);
  repository.lastSystemDate.mockResolvedValue(DATE);
  repository.settlements.mockResolvedValue([
    settlement('s-a', FUND_A, 'class-a'),
    settlement('s-b', FUND_B, 'class-b'),
  ]);
  repository.names.mockResolvedValue({
    funds: new Map([
      [FUND_A, 'Fundo A'],
      [FUND_B, 'Fundo B'],
    ]),
    classes: new Map([
      ['class-a', 'Sênior A'],
      ['class-b', 'Sênior B'],
    ]),
    closedOn: new Map(),
  });
  repository.controlRuns.mockResolvedValue({
    compliance: new Map(),
    liquidity: new Map(),
    risk: new Map(),
    breaches: [],
  });
  repository.fundAgenda.mockResolvedValue([
    {
      id: 'o-a',
      date: DATE,
      title: 'Assembleia A',
      category: 'assembleia',
      fundId: FUND_A,
      classId: null,
    },
    {
      id: 'o-b',
      date: DATE,
      title: 'Assembleia B',
      category: 'assembleia',
      fundId: FUND_B,
      classId: null,
    },
  ]);
  repository.maturities.mockResolvedValue([
    { fundId: FUND_A, instrumentId: 'inst-1', description: 'CRI X', date: DATE, value: 10 },
    { fundId: FUND_B, instrumentId: 'inst-1', description: 'CRI X', date: DATE, value: 20 },
  ]);
  repository.assetEventPayments.mockResolvedValue([
    { id: 'e1', instrumentId: 'inst-1', kind: 'rendimento', date: DATE, perUnit: 1 },
  ]);
  repository.instrumentNames.mockResolvedValue(new Map([['inst-1', 'CRI X']]));
});

describe('fechamento do dia no escopo por gestora', () => {
  it('as subclasses, os controles, as liquidações e os totais são só dos fundos do escopo', async () => {
    scopeDb.fundIdsInScope.mockResolvedValue(new Set([FUND_A]));
    const day = await closingService.day(DATE, SCOPE_A);
    expect(day.closing.lines.map((l) => l.fundId)).toEqual([FUND_A]);
    expect(day.closing.total).toBe(1);
    // O PL recebido soma só o fundo do escopo (100), nunca a casa inteira (400).
    expect(day.closing.receivedNetAssets).toBe(100);
    expect(day.controls.map((c) => c.fundId)).toEqual([FUND_A]);
    expect(day.settlements.map((s) => s.id)).toEqual(['s-a']);
    expect(repository.controlRuns).toHaveBeenCalledWith([FUND_A]);
    // A data do sistema também é lida só dos fundos do escopo.
    expect(repository.lastSystemDate).toHaveBeenCalledWith(new Set([FUND_A]));
  });

  it('quem vê todas as gestoras fecha o dia da casa inteira, sem filtro', async () => {
    scopeDb.fundIdsInScope.mockResolvedValue(null);
    const day = await closingService.day(DATE, SCOPE_ALL);
    expect(day.closing.lines.map((l) => l.fundId).sort()).toEqual([FUND_A, FUND_B]);
    expect(day.closing.receivedNetAssets).toBe(400);
    expect(day.settlements).toHaveLength(2);
    expect(repository.lastSystemDate).toHaveBeenCalledWith(null);
  });

  it('sem fundo no escopo, o dia vem vazio (sem erro)', async () => {
    scopeDb.fundIdsInScope.mockResolvedValue(new Set());
    const day = await closingService.day(DATE, SCOPE_A);
    expect(day.closing.total).toBe(0);
    expect(day.closing.receivedNetAssets).toBe(0);
    expect(day.controls).toEqual([]);
    expect(day.settlements).toEqual([]);
  });
});

describe('eventos próximos no escopo por gestora', () => {
  it('a agenda e os vencimentos são só dos fundos do escopo; o pagamento do ativo segue aberto', async () => {
    scopeDb.fundIdsInScope.mockResolvedValue(new Set([FUND_A]));
    const upcoming = await closingService.upcoming(DATE, 30, SCOPE_A);
    expect(upcoming.agenda.map((a) => a.fundId)).toEqual([FUND_A]);
    expect(upcoming.maturities).toHaveLength(1);
    expect(upcoming.maturities[0].fundIds).toEqual([FUND_A]);
    // O valor na carteira é só o do fundo do escopo (10), não a soma com o fundo de fora (30).
    expect(upcoming.maturities[0].value).toBe(10);
    expect(upcoming.payments).toHaveLength(1);
  });

  it('quem vê todas as gestoras recebe a agenda e os vencimentos de todos', async () => {
    scopeDb.fundIdsInScope.mockResolvedValue(null);
    const upcoming = await closingService.upcoming(DATE, 30, SCOPE_ALL);
    expect(upcoming.agenda).toHaveLength(2);
    expect(upcoming.maturities[0].fundIds).toEqual([FUND_A, FUND_B]);
    expect(upcoming.maturities[0].value).toBe(30);
  });
});
