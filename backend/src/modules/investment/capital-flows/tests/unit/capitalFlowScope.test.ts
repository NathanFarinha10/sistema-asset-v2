import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Sem autenticação real: `authenticate` só põe um usuário na requisição.
vi.mock('@shared/config/env', async (original) => {
  const actual = await original<typeof import('@shared/config/env')>();
  return { ...actual, env: { ...actual.env, authDisabled: true } };
});

const repository = vi.hoisted(() => ({
  fundInfo: vi.fn(),
  flowsOfFund: vi.fn(),
  findFlow: vi.fn(),
  createFlow: vi.fn(),
  annulFlow: vi.fn(),
  correctFlow: vi.fn(),
}));
vi.mock('../../repositories/capitalFlowRepository', () => repository);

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

import type { ManagerScope } from '@shared/domain/managerScope';
import { AppError } from '@shared/errors';

import { errorHandler } from '../../../../../api/middlewares';
import { capitalFlowsRouter } from '../../routes';
import { capitalFlowService } from '../../services/capitalFlowService';

const IN = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const OUT = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const FLOW = '66666666-6666-4666-8666-666666666666';
const NOW = new Date('2026-12-16T15:00:00.000Z');
const SCOPE: ManagerScope = { userId: 'u1', all: false, managerCnpjs: ['11111111000111'] };

const stored = (fundId: string) => ({
  id: FLOW,
  fundId,
  annulledAt: null,
  kind: 'aporte',
  fields: {
    classId: 'c1',
    date: '2026-12-10',
    requestDate: null,
    amount: 1000,
    quotas: null,
    offering: 'Oferta 1',
    label: null,
    note: null,
  },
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
  scopeDb.resolveManagerScope.mockResolvedValue(SCOPE);
  // Só o fundo de fora é recusado, como a guarda do banco faria.
  scopeDb.assertFundsInScope.mockImplementation(async (_scope: unknown, ids: readonly string[]) => {
    if (ids.includes(OUT)) {
      throw new AppError('Este fundo é de outra gestora.', 403, { code: 'FORA_DA_GESTORA' });
    }
  });
});

describe('captação registrada no escopo por gestora', () => {
  const annul = () => capitalFlowService.annul(SCOPE, FLOW, 'Lançado em duplicidade', 'u1', NOW);
  const correct = () =>
    capitalFlowService.correct(SCOPE, FLOW, { amount: 2000 }, 'Valor digitado errado', 'u1', NOW);

  it('anular o lançamento de fundo de fora é recusado e nada é gravado', async () => {
    repository.findFlow.mockResolvedValue(stored(OUT));
    expect(await code(annul())).toBe('FORA_DA_GESTORA');
    expect(repository.annulFlow).not.toHaveBeenCalled();
  });

  it('anular o lançamento de fundo do escopo segue o fluxo normal', async () => {
    repository.findFlow.mockResolvedValue(stored(IN));
    await expect(annul()).resolves.toEqual({ id: FLOW, fundId: IN });
    expect(repository.annulFlow).toHaveBeenCalledTimes(1);
  });

  it('corrigir o lançamento de fundo de fora é recusado e nada é gravado', async () => {
    repository.findFlow.mockResolvedValue(stored(OUT));
    expect(await code(correct())).toBe('FORA_DA_GESTORA');
    expect(repository.correctFlow).not.toHaveBeenCalled();
  });

  it('lançamento que não existe segue sendo 404, não 403', async () => {
    repository.findFlow.mockResolvedValue(null);
    expect(await code(annul())).toBe('LANCAMENTO_NAO_ENCONTRADO');
  });
});

describe('rotas da captação de um fundo no escopo por gestora', () => {
  const app = express();
  app.use(express.json());
  app.use('/capital-flows', capitalFlowsRouter);
  app.use(errorHandler);

  it('ler o fundo de fora é recusado com 403 FORA_DA_GESTORA, antes de ir ao banco', async () => {
    const response = await request(app).get(`/capital-flows/funds/${OUT}`);
    expect(response.status).toBe(403);
    expect(response.body.error).toMatchObject({ code: 'FORA_DA_GESTORA' });
    expect(repository.fundInfo).not.toHaveBeenCalled();
  });

  it('lançar no fundo de fora é recusado com 403 FORA_DA_GESTORA, antes de ir ao banco', async () => {
    const response = await request(app).post(`/capital-flows/funds/${OUT}/flows`).send({});
    expect(response.status).toBe(403);
    expect(response.body.error).toMatchObject({ code: 'FORA_DA_GESTORA' });
    expect(repository.createFlow).not.toHaveBeenCalled();
  });

  it('o fundo do escopo passa pela guarda e a rota segue (404 se o fundo não existe)', async () => {
    repository.fundInfo.mockResolvedValue(null);
    const response = await request(app).get(`/capital-flows/funds/${IN}`);
    expect(response.status).toBe(404);
    expect(response.body.error).toMatchObject({ code: 'FUNDO_NAO_ENCONTRADO' });
  });
});
