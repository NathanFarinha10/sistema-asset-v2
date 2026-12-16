import { beforeEach, describe, expect, it, vi } from 'vitest';

const repository = vi.hoisted(() => ({
  classes: vi.fn(),
  quotaSeries: vi.fn(),
  portfolioCounts: vi.fn(),
  eventsByClass: vi.fn(),
  marketIndexes: vi.fn(),
  benchmarks: vi.fn(),
  findBenchmark: vi.fn(),
  createBenchmark: vi.fn(),
  endBenchmark: vi.fn(),
  userNames: vi.fn(),
}));
vi.mock('../../repositories/performanceRepository', () => repository);

// O escopo por gestora lê o banco; o teste o troca por uma versão em memória.
const scopeDb = vi.hoisted(() => ({
  fundIdsInScope: vi.fn(),
  assertFundsInScope: vi.fn(),
}));
vi.mock('@shared/database/managerScope', () => scopeDb);

import type { ManagerScope } from '@shared/domain/managerScope';
import { AppError } from '@shared/errors';

import { performanceService } from '../../services/performanceService';

const FUND_A = 'fundo-a';
const FUND_B = 'fundo-b';
const NOW = new Date('2026-12-16T15:00:00.000Z');
const SCOPE_A: ManagerScope = { userId: 'u1', all: false, managerCnpjs: ['11111111000111'] };
const SCOPE_ALL: ManagerScope = { userId: 'u2', all: true, managerCnpjs: [] };

const label = (classId: string, fundId: string) => ({
  classId,
  className: `Sênior ${classId}`,
  fundId,
  fundName: `Fundo ${fundId}`,
  ended: false,
});

const stored = (id: string, classId: string) => ({
  id,
  classId,
  kind: 'indice',
  indexCode: 'CDI',
  percent: null,
  spread: null,
  validFrom: '2026-01-01',
  validTo: null,
  note: 'Regulamento',
  createdBy: null,
  createdAt: NOW,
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
  repository.classes.mockResolvedValue([label('class-a', FUND_A), label('class-b', FUND_B)]);
  repository.quotaSeries.mockResolvedValue([]);
  repository.eventsByClass.mockResolvedValue(new Map());
  repository.marketIndexes.mockResolvedValue(new Map());
  repository.benchmarks.mockResolvedValue([
    stored('bench-a', 'class-a'),
    stored('bench-b', 'class-b'),
  ]);
  repository.userNames.mockResolvedValue(new Map());
});

describe('performance no escopo por gestora', () => {
  it('o ranking só calcula as subclasses dos fundos do escopo', async () => {
    await performanceService.ranking(SCOPE_A, '2026-12-10');
    expect(repository.quotaSeries.mock.calls.map((call) => call[0])).toEqual(['class-a']);
  });

  it('quem vê todas as gestoras tem o ranking de todas as subclasses', async () => {
    scopeDb.fundIdsInScope.mockResolvedValue(null);
    await performanceService.ranking(SCOPE_ALL, '2026-12-10');
    expect(repository.quotaSeries.mock.calls.map((call) => call[0])).toEqual([
      'class-a',
      'class-b',
    ]);
  });

  it('a subclasse de fundo de fora é recusada (403); a do escopo segue; a que não existe é 404', async () => {
    expect(await code(performanceService.classDetail(SCOPE_A, 'class-b', '2026-12-10'))).toBe(
      'FORA_DA_GESTORA',
    );
    // Passou da conferência de escopo: só falta cota na série (o mock devolve série vazia).
    expect(await code(performanceService.classDetail(SCOPE_A, 'class-a', '2026-12-10'))).toBe(
      'SEM_SERIE_DE_COTA',
    );
    expect(await code(performanceService.classDetail(SCOPE_A, 'class-x', '2026-12-10'))).toBe(
      'CLASSE_NAO_ENCONTRADA',
    );
  });

  it('a lista de benchmarks traz só as subclasses e os benchmarks do escopo', async () => {
    const list = await performanceService.benchmarkList(SCOPE_A);
    expect(list.classes.map((c) => c.classId)).toEqual(['class-a']);
    expect(list.list.map((b) => b.id)).toEqual(['bench-a']);
  });

  it('quem vê todas as gestoras recebe todos os benchmarks', async () => {
    scopeDb.fundIdsInScope.mockResolvedValue(null);
    const list = await performanceService.benchmarkList(SCOPE_ALL);
    expect(list.classes).toHaveLength(2);
    expect(list.list).toHaveLength(2);
  });

  it('cadastrar benchmark em subclasse de fundo de fora é recusado e nada é gravado', async () => {
    const input = {
      classId: 'class-b',
      kind: 'indice' as const,
      indexCode: 'CDI',
      percent: null,
      spread: null,
      validFrom: '2026-01-01',
      note: 'Regulamento',
    };
    expect(await code(performanceService.createBenchmark(SCOPE_A, input, 'u1', NOW))).toBe(
      'FORA_DA_GESTORA',
    );
    expect(repository.createBenchmark).not.toHaveBeenCalled();
  });

  it('encerrar o benchmark de subclasse de fundo de fora é recusado; o do escopo é encerrado', async () => {
    repository.findBenchmark.mockResolvedValue({
      id: 'bench-b',
      classId: 'class-b',
      validTo: null,
      validFrom: new Date('2026-01-01T00:00:00.000Z'),
    });
    expect(await code(performanceService.endBenchmark(SCOPE_A, 'bench-b', null, 'u1', NOW))).toBe(
      'FORA_DA_GESTORA',
    );
    expect(repository.endBenchmark).not.toHaveBeenCalled();

    repository.findBenchmark.mockResolvedValue({
      id: 'bench-a',
      classId: 'class-a',
      validTo: null,
      validFrom: new Date('2026-01-01T00:00:00.000Z'),
    });
    await performanceService.endBenchmark(SCOPE_A, 'bench-a', null, 'u1', NOW);
    expect(repository.endBenchmark).toHaveBeenCalledTimes(1);
  });
});
