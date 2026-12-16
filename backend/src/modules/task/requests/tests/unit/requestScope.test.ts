import { beforeEach, describe, expect, it, vi } from 'vitest';

const repository = vi.hoisted(() => ({
  find: vi.fn(),
  triage: vi.fn(),
  convert: vi.fn(),
  close: vi.fn(),
  create: vi.fn(),
  fundExists: vi.fn(),
  userName: vi.fn(),
  funds: vi.fn(),
  QUEUE_ORIGIN: 'solicitacao',
}));
vi.mock('../../repositories/requestRepository', () => repository);

// O escopo por gestora lê o banco; o teste o troca por uma versão em memória.
const scopeDb = vi.hoisted(() => ({
  assertFundsInScope: vi.fn(),
}));
vi.mock('@shared/database/managerScope', () => scopeDb);

import type { ManagerScope } from '@shared/domain/managerScope';
import { AppError } from '@shared/errors';

import { requestService } from '../../services/requestService';

const NOW = new Date('2026-12-16T15:00:00.000Z');
const FUND = '33333333-3333-4333-8333-333333333333';

const MEMBER: ManagerScope = { userId: 'u1', all: false, managerCnpjs: ['11111111000111'] };

const request = (change: Record<string, unknown> = {}) => ({
  id: 'r1',
  status: 'nova',
  areaSlug: null,
  queueItemId: null,
  fundId: null,
  createdBy: 'outra-pessoa',
  ...change,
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

const outOfScope = () => new AppError('fora', 403, { code: 'FORA_DA_GESTORA' });

beforeEach(() => {
  Object.values(repository).forEach((value) => {
    if (typeof value === 'function') value.mockReset();
  });
  scopeDb.assertFundsInScope.mockReset();
});

describe('triar, converter e encerrar respeitam o escopo', () => {
  it('a solicitação que cita fundo de outra gestora é recusada com 403', async () => {
    repository.find.mockResolvedValue(request({ fundId: FUND }));
    scopeDb.assertFundsInScope.mockRejectedValue(outOfScope());
    const result = await failure(requestService.triage('r1', 'analise', undefined, MEMBER));
    expect(result).toEqual({ code: 'FORA_DA_GESTORA', status: 403 });
    expect(scopeDb.assertFundsInScope).toHaveBeenCalledWith(MEMBER, [FUND]);
    expect(repository.triage).not.toHaveBeenCalled();
  });

  it('a recusa vale também para converter e encerrar', async () => {
    repository.find.mockResolvedValue(request({ fundId: FUND }));
    scopeDb.assertFundsInScope.mockRejectedValue(outOfScope());
    const converted = await failure(requestService.convert('r1', null, 'u1', MEMBER));
    const closed = await failure(requestService.close('r1', 'atendida', 'Feito.', 'u1', MEMBER));
    expect(converted.code).toBe('FORA_DA_GESTORA');
    expect(closed.code).toBe('FORA_DA_GESTORA');
    expect(repository.convert).not.toHaveBeenCalled();
    expect(repository.close).not.toHaveBeenCalled();
  });

  it('a que cita fundo da gestora da pessoa passa', async () => {
    repository.find.mockResolvedValue(request({ fundId: FUND }));
    await requestService.triage('r1', 'analise', undefined, MEMBER);
    expect(repository.triage).toHaveBeenCalledWith('r1', 'analise', undefined);
  });

  it('a que não cita fundo não tem gestora a conferir: a triagem a enxerga', async () => {
    repository.find.mockResolvedValue(request());
    await requestService.triage('r1', 'analise', undefined, MEMBER);
    expect(scopeDb.assertFundsInScope).toHaveBeenCalledWith(MEMBER, []);
    expect(repository.triage).toHaveBeenCalled();
  });

  it('solicitação inexistente continua sendo 404', async () => {
    repository.find.mockResolvedValue(null);
    const result = await failure(requestService.triage('r1', 'analise', undefined, MEMBER));
    expect(result).toEqual({ code: 'NAO_ENCONTRADO', status: 404 });
  });
});

describe('registrar solicitação citando um fundo', () => {
  const input = {
    title: 'Pedido',
    description: null,
    requesterKind: 'interno' as const,
    requesterName: 'Maria',
    channel: 'email' as const,
    receivedOn: null,
    dueDate: null,
  };

  beforeEach(() => {
    repository.fundExists.mockResolvedValue(true);
    repository.create.mockResolvedValue({ id: 'novo' });
  });

  it('o fundo de fora da gestora da pessoa é recusado', async () => {
    scopeDb.assertFundsInScope.mockRejectedValue(outOfScope());
    const result = await failure(
      requestService.create({ ...input, fundId: FUND }, 'u1', MEMBER, NOW),
    );
    expect(result.code).toBe('FORA_DA_GESTORA');
    expect(scopeDb.assertFundsInScope).toHaveBeenCalledWith(MEMBER, [FUND]);
    expect(repository.create).not.toHaveBeenCalled();
  });

  it('sem fundo, não há gestora a conferir', async () => {
    await requestService.create({ ...input, fundId: null }, 'u1', MEMBER, NOW);
    expect(scopeDb.assertFundsInScope).toHaveBeenCalledWith(MEMBER, []);
    expect(repository.create).toHaveBeenCalled();
  });
});
