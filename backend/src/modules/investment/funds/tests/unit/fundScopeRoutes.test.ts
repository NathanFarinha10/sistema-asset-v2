import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Sem autenticação real: `authenticate` só põe um usuário na requisição.
vi.mock('@shared/config/env', async (original) => {
  const actual = await original<typeof import('@shared/config/env')>();
  return { ...actual, env: { ...actual.env, authDisabled: true } };
});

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
import { fundOverviewRouter } from '../../routes';

const OUT = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const POSITION = '99999999-9999-4999-8999-999999999999';
const CLASS = '88888888-8888-4888-8888-888888888888';
const ANCHOR = '77777777-7777-4777-8777-777777777777';

const app = express();
app.use(express.json());
app.use('/funds', fundOverviewRouter);
app.use(errorHandler);

beforeEach(() => {
  vi.resetAllMocks();
  scopeDb.resolveManagerScope.mockResolvedValue({ userId: 'u1', all: false, managerCnpjs: [] });
  // Só o fundo de fora é recusado, como a guarda do banco faria.
  scopeDb.assertFundsInScope.mockImplementation(async (_scope: unknown, ids: readonly string[]) => {
    if (ids.includes(OUT)) {
      throw new AppError('Este fundo é de outra gestora.', 403, { code: 'FORA_DA_GESTORA' });
    }
  });
});

/** Toda rota `/funds/:id/...` é de um fundo: a de um fundo de fora é recusada antes do controller. */
const FUND_ROUTES: { method: 'get' | 'post' | 'put'; path: string }[] = [
  { method: 'get', path: `/funds/${OUT}` },
  { method: 'get', path: `/funds/${OUT}/evolution` },
  { method: 'get', path: `/funds/${OUT}/analysis?classe=${CLASS}` },
  { method: 'get', path: `/funds/${OUT}/reports/management` },
  { method: 'get', path: `/funds/${OUT}/positions/${POSITION}` },
  { method: 'get', path: `/funds/${OUT}/positions/${POSITION}/comparison` },
  { method: 'get', path: `/funds/${OUT}/positions/${POSITION}/provisions` },
  { method: 'get', path: `/funds/${OUT}/positions/${POSITION}/cost-anchors` },
  { method: 'post', path: `/funds/${OUT}/cost-anchors` },
  { method: 'post', path: `/funds/${OUT}/cost-anchors/${ANCHOR}/annul` },
  { method: 'put', path: `/funds/${OUT}/provision-aliases/123` },
  { method: 'get', path: `/funds/${OUT}/classes/${CLASS}/fees` },
  { method: 'get', path: `/funds/${OUT}/classes/${CLASS}/differences` },
];

describe('rotas de um fundo (Gestão › Fundos) no escopo por gestora', () => {
  it.each(FUND_ROUTES)(
    '$method $path recusa o fundo de fora com 403 FORA_DA_GESTORA',
    async ({ method, path }) => {
      const response = await request(app)[method](path).send({});
      expect(response.status).toBe(403);
      expect(response.body.error).toMatchObject({ code: 'FORA_DA_GESTORA' });
      expect(scopeDb.assertFundsInScope).toHaveBeenCalledTimes(1);
      expect(scopeDb.assertFundsInScope.mock.calls[0][1]).toEqual([OUT]);
    },
  );
});
