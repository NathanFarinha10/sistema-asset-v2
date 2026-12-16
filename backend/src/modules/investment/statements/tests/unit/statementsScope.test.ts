import { beforeEach, describe, expect, it, vi } from 'vitest';

const repository = vi.hoisted(() => ({
  classOf: vi.fn(),
  findEntryById: vi.fn(),
  findEntry: vi.fn(),
  currentAssignment: vi.fn(),
  assignTemplate: vi.fn(),
  findTemplate: vi.fn(),
  portfolioMonths: vi.fn(),
  entryHeads: vi.fn(),
  userNames: vi.fn(),
  closedEntries: vi.fn(),
  createEntry: vi.fn(),
  saveLines: vi.fn(),
  setStatus: vi.fn(),
  monthPortfolios: vi.fn(),
  netCapitalOfMonth: vi.fn(),
}));
vi.mock('../../repositories/statementsRepository', () => repository);

// O escopo por gestora lê o banco; o teste o troca por uma versão em memória.
const scopeDb = vi.hoisted(() => ({
  fundIdsInScope: vi.fn(),
  assertFundsInScope: vi.fn(),
}));
vi.mock('@shared/database/managerScope', () => scopeDb);

import type { ManagerScope } from '@shared/domain/managerScope';
import { AppError } from '@shared/errors';

import { statementsService } from '../../services/statementsService';

const FUND_IN = 'fundo-dentro';
const FUND_OUT = 'fundo-de-fora';
const CLASS_IN = 'classe-dentro';
const CLASS_OUT = 'classe-de-fora';
const ENTRY_IN = 'apuracao-dentro';
const ENTRY_OUT = 'apuracao-de-fora';
const SCOPE: ManagerScope = { userId: 'u1', all: false, managerCnpjs: ['11111111000111'] };

const entry = (id: string, fundId: string, classId: string, status = 'rascunho') => ({
  id,
  fundId,
  classId,
  period: '2026-11',
  status,
  lines: [],
  events: [],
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
    if (ids.includes(FUND_OUT)) {
      throw new AppError('Este fundo é de outra gestora.', 403, { code: 'FORA_DA_GESTORA' });
    }
  });
  repository.classOf.mockImplementation(async (classId: string) => {
    if (classId === CLASS_IN) return { id: CLASS_IN, fundId: FUND_IN };
    if (classId === CLASS_OUT) return { id: CLASS_OUT, fundId: FUND_OUT };
    return null;
  });
  repository.findEntryById.mockImplementation(async (id: string) => {
    if (id === ENTRY_IN) return entry(ENTRY_IN, FUND_IN, CLASS_IN);
    if (id === ENTRY_OUT) return entry(ENTRY_OUT, FUND_OUT, CLASS_OUT);
    return null;
  });
  repository.findEntry.mockResolvedValue(null);
  repository.userNames.mockResolvedValue(new Map());
  repository.currentAssignment.mockResolvedValue(null);
  repository.entryHeads.mockResolvedValue([]);
  repository.portfolioMonths.mockResolvedValue([]);
  repository.closedEntries.mockResolvedValue([]);
});

describe('demonstrações por subclasse no escopo por gestora', () => {
  it('a subclasse de fundo de fora é recusada em toda leitura, sem tocar o banco dela', async () => {
    expect(await code(statementsService.assignment(SCOPE, CLASS_OUT))).toBe('FORA_DA_GESTORA');
    expect(await code(statementsService.periods(SCOPE, CLASS_OUT))).toBe('FORA_DA_GESTORA');
    expect(await code(statementsService.entry(SCOPE, CLASS_OUT, '2026-11'))).toBe(
      'FORA_DA_GESTORA',
    );
    expect(await code(statementsService.consolidation(SCOPE, CLASS_OUT, 'mensal', 2026))).toBe(
      'FORA_DA_GESTORA',
    );
    expect(repository.currentAssignment).not.toHaveBeenCalled();
    expect(repository.entryHeads).not.toHaveBeenCalled();
    expect(repository.findEntry).not.toHaveBeenCalled();
    expect(repository.closedEntries).not.toHaveBeenCalled();
  });

  it('a subclasse do escopo é lida normalmente', async () => {
    repository.currentAssignment.mockResolvedValue({ id: 'a1', templateId: 't1' });
    expect(await statementsService.assignment(SCOPE, CLASS_IN)).toEqual({
      id: 'a1',
      templateId: 't1',
    });
    expect(await statementsService.entry(SCOPE, CLASS_IN, '2026-11')).toBeNull();
  });

  it('a subclasse que não existe segue sendo 404, não 403', async () => {
    expect(await code(statementsService.assignment(SCOPE, 'classe-x'))).toBe(
      'CLASSE_NAO_ENCONTRADA',
    );
  });

  it('atribuir modelo e abrir apuração em subclasse de fundo de fora é recusado', async () => {
    expect(await code(statementsService.assign(SCOPE, CLASS_OUT, 'modelo-1', 'u1'))).toBe(
      'FORA_DA_GESTORA',
    );
    expect(await code(statementsService.startEntry(SCOPE, CLASS_OUT, '2026-11', 'u1'))).toBe(
      'FORA_DA_GESTORA',
    );
    expect(repository.assignTemplate).not.toHaveBeenCalled();
    expect(repository.createEntry).not.toHaveBeenCalled();
  });

  it('recalcular, editar, fechar e reabrir a apuração de fundo de fora é recusado', async () => {
    const lines = [{ id: 'l1', value: 10, note: null }];
    expect(await code(statementsService.recalculate(SCOPE, ENTRY_OUT, 'u1'))).toBe(
      'FORA_DA_GESTORA',
    );
    expect(await code(statementsService.saveLines(SCOPE, ENTRY_OUT, lines, 'u1'))).toBe(
      'FORA_DA_GESTORA',
    );
    expect(await code(statementsService.close(SCOPE, ENTRY_OUT, 'u1'))).toBe('FORA_DA_GESTORA');
    expect(await code(statementsService.reopen(SCOPE, ENTRY_OUT, 'Erro na conta', 'u1'))).toBe(
      'FORA_DA_GESTORA',
    );
    expect(repository.saveLines).not.toHaveBeenCalled();
    expect(repository.setStatus).not.toHaveBeenCalled();
  });

  it('a apuração do escopo segue o fluxo normal (fechar)', async () => {
    repository.findEntry.mockResolvedValue(entry(ENTRY_IN, FUND_IN, CLASS_IN, 'fechado'));
    await statementsService.close(SCOPE, ENTRY_IN, 'u1');
    expect(repository.setStatus).toHaveBeenCalledTimes(1);
  });

  it('a apuração que não existe segue sendo 404, não 403', async () => {
    expect(await code(statementsService.close(SCOPE, 'apuracao-x', 'u1'))).toBe(
      'APURACAO_NAO_ENCONTRADA',
    );
  });
});
