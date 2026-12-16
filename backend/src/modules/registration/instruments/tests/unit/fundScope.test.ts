import { beforeEach, describe, expect, it, vi } from 'vitest';

const drafts = vi.hoisted(() => ({
  carteiraLine: vi.fn(),
  houseClassIsins: vi.fn(),
}));
vi.mock('../../repositories/lineDraftRepository', () => drafts);

const writes = vi.hoisted(() => ({
  instrumentExists: vi.fn(),
  createdBy: vi.fn(),
  openIdentifiers: vi.fn(),
  history: vi.fn(),
  usageInFunds: vi.fn(),
  mergesOf: vi.fn(),
  instrumentName: vi.fn(),
  userNames: vi.fn(),
}));
vi.mock('../../repositories/instrumentWriteRepository', () => writes);

// O escopo por gestora lê o banco; o teste o troca por uma versão em memória.
const scopeDb = vi.hoisted(() => ({ fundIdsInScope: vi.fn() }));
vi.mock('@shared/database/managerScope', () => scopeDb);
vi.mock('@shared/database/approvalRequests', () => ({ openApprovalRequest: vi.fn() }));

import type { ManagerScope } from '@shared/domain/managerScope';

import { instrumentWriteService } from '../../services/instrumentWriteService';
import { lineDraftService } from '../../services/lineDraftService';

const MEMBER: ManagerScope = { userId: 'u1', all: false, managerCnpjs: ['11111111000111'] };
const ALL: ManagerScope = { userId: 'u2', all: true, managerCnpjs: [] };

const line = (fundId: string | null) => ({
  block: 'titprivado',
  code: null,
  isin: null,
  description: 'CRI Exemplo',
  issuerCnpj: null,
  indexer: null,
  maturity: null,
  marketValue: 1000,
  instrumentId: null,
  positionDate: '2026-12-15',
  fundId,
  source: 'xml_anbima',
  fundName: 'Fundo Exemplo',
});

async function failure(promise: Promise<unknown>): Promise<{ code?: string; status?: number }> {
  try {
    await promise;
  } catch (error) {
    const { code, statusCode } = error as { code?: string; statusCode?: number };
    return { code, status: statusCode };
  }
  return {};
}

beforeEach(() => {
  Object.values(drafts).forEach((fn) => fn.mockReset());
  Object.values(writes).forEach((fn) => fn.mockReset());
  scopeDb.fundIdsInScope.mockReset();
  drafts.houseClassIsins.mockResolvedValue(new Set());
});

describe('rascunho do novo instrumento a partir da carteira', () => {
  it('a linha de um fundo da gestora da pessoa abre o rascunho', async () => {
    drafts.carteiraLine.mockResolvedValue(line('a1'));
    scopeDb.fundIdsInScope.mockResolvedValue(new Set(['a1']));
    const result = await lineDraftService.fromLine('p1', 3, MEMBER);
    expect(result.line.fundId).toBe('a1');
    expect(drafts.carteiraLine).toHaveBeenCalledWith('p1', 3);
  });

  it('a linha de um fundo de fora recusa com 403 FORA_DA_GESTORA', async () => {
    drafts.carteiraLine.mockResolvedValue(line('b2'));
    scopeDb.fundIdsInScope.mockResolvedValue(new Set(['a1']));
    expect(await failure(lineDraftService.fromLine('p1', 3, MEMBER))).toEqual({
      code: 'FORA_DA_GESTORA',
      status: 403,
    });
  });

  it('a carteira sem fundo casado só abre para quem vê todas', async () => {
    drafts.carteiraLine.mockResolvedValue(line(null));
    scopeDb.fundIdsInScope.mockResolvedValue(new Set(['a1']));
    const outside = await failure(lineDraftService.fromLine('p1', 3, MEMBER));
    expect(outside.code).toBe('FORA_DA_GESTORA');
    scopeDb.fundIdsInScope.mockResolvedValue(null);
    expect(await failure(lineDraftService.fromLine('p1', 3, ALL))).toEqual({});
  });

  it('linha inexistente continua sendo 404', async () => {
    drafts.carteiraLine.mockResolvedValue(null);
    expect(await failure(lineDraftService.fromLine('p1', 3, MEMBER))).toEqual({
      code: 'LINHA_NAO_ENCONTRADA',
      status: 404,
    });
    expect(scopeDb.fundIdsInScope).not.toHaveBeenCalled();
  });
});

describe('onde o instrumento é usado (ficha de edição)', () => {
  const usage = { adminLines: 2, boletas: 1, fundMovements: 0, operations: 0, committeeItems: 0 };

  beforeEach(() => {
    writes.instrumentExists.mockResolvedValue(true);
    writes.createdBy.mockResolvedValue(null);
    writes.openIdentifiers.mockResolvedValue([]);
    writes.history.mockResolvedValue({ versions: [], identifiers: [], people: new Map() });
    writes.usageInFunds.mockResolvedValue(usage);
    writes.mergesOf.mockResolvedValue([]);
    writes.userNames.mockResolvedValue(new Map());
  });

  it('a contagem vale só para os fundos do escopo', async () => {
    scopeDb.fundIdsInScope.mockResolvedValue(new Set(['a1', 'a2']));
    const record = await instrumentWriteService.record('i1', MEMBER);
    expect(writes.usageInFunds).toHaveBeenCalledWith('i1', ['a1', 'a2']);
    expect(record.usage).toEqual(usage);
  });

  it('quem vê todas conta todos os fundos', async () => {
    scopeDb.fundIdsInScope.mockResolvedValue(null);
    await instrumentWriteService.record('i1', ALL);
    expect(writes.usageInFunds).toHaveBeenCalledWith('i1', null);
  });

  it('quem não tem fundo nenhum no escopo não vê uso nenhum', async () => {
    scopeDb.fundIdsInScope.mockResolvedValue(new Set());
    await instrumentWriteService.record('i1', MEMBER);
    expect(writes.usageInFunds).toHaveBeenCalledWith('i1', []);
  });
});
