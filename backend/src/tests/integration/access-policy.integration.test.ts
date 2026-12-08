import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { setCapabilityPolicy } from '@shared/domain/capabilities';

import { errorHandler, requireCapability } from '../../api/middlewares';
import { buildPolicy } from '../../modules/management/access/utils/accessRules';

vi.mock('@shared/config/env', async (original) => {
  const actual = await original<typeof import('@shared/config/env')>();
  return { ...actual, env: { ...actual.env, authDisabled: false } };
});

const appFor = (userId: string, permissions: string[]) => {
  const app = express();
  app.use((req, _res, next) => {
    req.auth = { userId, permissions } as typeof req.auth;
    next();
  });
  app.post('/boletas', requireCapability('lancar_boleta'), (_req, res) => {
    res.status(201).json({ ok: true });
  });
  app.use(errorHandler);
  return app;
};

afterEach(() => setCapabilityPolicy(null));

describe('rota de escrita com a política editada pelo Administrador', () => {
  it('o papel que ganhou a capacidade passa', async () => {
    setCapabilityPolicy(
      buildPolicy([{ role: 'Trader', capability: 'lancar_boleta', granted: true }], []),
    );
    const response = await request(appFor('u1', ['Trader'])).post('/boletas');
    expect(response.status).toBe(201);
  });

  it('o papel que perdeu a capacidade é recusado, e a mensagem lista quem ainda tem', async () => {
    setCapabilityPolicy(
      buildPolicy([{ role: 'Operações', capability: 'lancar_boleta', granted: false }], []),
    );
    const response = await request(appFor('u1', ['Operações'])).post('/boletas');
    expect(response.status).toBe(403);
    expect(response.body.error.details).toMatchObject({
      capacidade: 'lancar_boleta',
      papeis: ['Administrador'],
    });
  });

  it('a exceção da pessoa vale por cima do papel', async () => {
    setCapabilityPolicy(
      buildPolicy([], [{ userId: 'u1', capability: 'lancar_boleta', granted: true }]),
    );
    expect((await request(appFor('u1', ['Trader'])).post('/boletas')).status).toBe(201);
    expect((await request(appFor('u2', ['Trader'])).post('/boletas')).status).toBe(403);
  });

  it('a exceção que retira bloqueia quem o papel liberaria', async () => {
    setCapabilityPolicy(
      buildPolicy([], [{ userId: 'u1', capability: 'lancar_boleta', granted: false }]),
    );
    expect((await request(appFor('u1', ['Operações'])).post('/boletas')).status).toBe(403);
    expect((await request(appFor('u2', ['Operações'])).post('/boletas')).status).toBe(201);
  });
});
