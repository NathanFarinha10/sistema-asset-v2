import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

import { hasCapability } from '@shared/domain/capabilities';

import { errorHandler, requireCapability } from '../../api/middlewares';

// Com a autenticação ligada: é aí que o papel é conferido.
vi.mock('@shared/config/env', async (original) => {
  const actual = await original<typeof import('@shared/config/env')>();
  return { ...actual, env: { ...actual.env, authDisabled: false } };
});

const appFor = (permissions: string[] | null) => {
  const app = express();
  app.use((req, _res, next) => {
    if (permissions) req.auth = { userId: 'u1', permissions } as typeof req.auth;
    next();
  });
  app.post('/boletas', requireCapability('lancar_boleta'), (_req, res) => {
    res.status(201).json({ ok: true });
  });
  app.use(errorHandler);
  return app;
};

describe('capacidades por papel', () => {
  it('lançar boleta e estornar: Backoffice e Administrador', () => {
    expect(hasCapability(['Backoffice'], 'lancar_boleta')).toBe(true);
    expect(hasCapability(['Administrador'], 'estornar_lancamento')).toBe(true);
    expect(hasCapability(['Gestão', 'Mesa'], 'lancar_boleta')).toBe(false);
  });

  it('calcular a cota: também Gestão e Risco e compliance, não Mesa', () => {
    expect(hasCapability(['Gestão'], 'calcular_cota')).toBe(true);
    expect(hasCapability(['Risco e compliance'], 'calcular_cota')).toBe(true);
    expect(hasCapability(['Mesa'], 'calcular_cota')).toBe(false);
  });

  it('basta um dos papéis da pessoa ter a capacidade', () => {
    expect(hasCapability(['Mesa', 'Backoffice'], 'enviar_arquivo')).toBe(true);
    expect(hasCapability([], 'enviar_arquivo')).toBe(false);
  });
});

describe('rota de escrita com capacidade', () => {
  it('passa quem tem o papel', async () => {
    const response = await request(appFor(['Backoffice'])).post('/boletas');
    expect(response.status).toBe(201);
  });

  it('recusa com 403 e código estável quem não tem', async () => {
    const response = await request(appFor(['Mesa'])).post('/boletas');
    expect(response.status).toBe(403);
    expect(response.body.error).toMatchObject({
      code: 'SEM_PERMISSAO',
      message: 'Seu papel não permite lançar boleta. Fale com o Administrador.',
      details: { capacidade: 'lancar_boleta', papeis: ['Administrador', 'Backoffice'] },
    });
  });

  it('sem sessão é 401', async () => {
    const response = await request(appFor(null)).post('/boletas');
    expect(response.status).toBe(401);
  });
});
