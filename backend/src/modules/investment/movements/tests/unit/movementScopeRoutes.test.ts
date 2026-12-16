import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Sem autenticação real: `authenticate` só põe um usuário na requisição.
vi.mock('@shared/config/env', async (original) => {
  const actual = await original<typeof import('@shared/config/env')>();
  return { ...actual, env: { ...actual.env, authDisabled: true } };
});

const repository = vi.hoisted(() => ({
  listMovements: vi.fn(),
}));
vi.mock('../../repositories/movementRepository', () => repository);

// O escopo por gestora lê o banco; o teste o troca por uma versão em memória.
const scopeDb = vi.hoisted(() => ({
  resolveManagerScope: vi.fn(),
  resolveManagerScopeOfUser: vi.fn(),
  fundIdsInScope: vi.fn(),
  assertFundsInScope: vi.fn(),
  fundScopeWhere: vi.fn(),
  itemScopeWhere: vi.fn(),
  managerCnpjOfFund: vi.fn(),
}));
vi.mock('@shared/database/managerScope', () => scopeDb);

import { AppError } from '@shared/errors';

import { errorHandler } from '../../../../../api/middlewares';
import { movementsRouter } from '../../routes';

const IN = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const OUT = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

const app = express();
app.use(express.json());
app.use('/movements', movementsRouter);
app.use(errorHandler);

beforeEach(() => {
  vi.resetAllMocks();
  scopeDb.resolveManagerScope.mockResolvedValue({ userId: 'u1', all: false, managerCnpjs: [] });
  scopeDb.fundIdsInScope.mockResolvedValue(new Set([IN]));
  // Só o fundo de fora é recusado, como a guarda do banco faria.
  scopeDb.assertFundsInScope.mockImplementation(async (_scope: unknown, ids: readonly string[]) => {
    if (ids.includes(OUT)) {
      throw new AppError('Este fundo é de outra gestora.', 403, { code: 'FORA_DA_GESTORA' });
    }
  });
  repository.listMovements.mockResolvedValue({ rows: [], truncated: false });
});

describe('histórico de movimentações no escopo por gestora', () => {
  it('pedir o fundo de fora é recusado com 403 FORA_DA_GESTORA, antes de ir ao banco', async () => {
    const response = await request(app).get(`/movements?fundo_id=${OUT}`);
    expect(response.status).toBe(403);
    expect(response.body.error).toMatchObject({ code: 'FORA_DA_GESTORA' });
    expect(repository.listMovements).not.toHaveBeenCalled();
  });

  it('sem fundo na consulta, a lista é restrita aos fundos do escopo', async () => {
    const response = await request(app).get('/movements');
    expect(response.status).toBe(200);
    expect(repository.listMovements.mock.calls[0][0].fundIds).toEqual([IN]);
  });

  it('pedir um fundo do escopo passa pela guarda e lista só ele', async () => {
    const response = await request(app).get(`/movements?fundo_id=${IN}`);
    expect(response.status).toBe(200);
    expect(repository.listMovements.mock.calls[0][0].fundIds).toEqual([IN]);
  });
});
