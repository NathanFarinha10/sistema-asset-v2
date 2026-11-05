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
  it('lançar boleta e estornar: Operações e Administrador', () => {
    expect(hasCapability(['Operações'], 'lancar_boleta')).toBe(true);
    expect(hasCapability(['Administrador'], 'estornar_lancamento')).toBe(true);
    expect(hasCapability(['Diretor de gestão', 'Gestor de portfólio'], 'lancar_boleta')).toBe(
      false,
    );
  });

  it('calcular a cota: também gestão, risco e controller; não investimentos', () => {
    expect(hasCapability(['Diretor de gestão'], 'calcular_cota')).toBe(true);
    expect(hasCapability(['Analista de risco e compliance'], 'calcular_cota')).toBe(true);
    expect(hasCapability(['Analista de investimentos'], 'calcular_cota')).toBe(false);
  });

  it('editar a organização: Administrador e Diretor de gestão', () => {
    expect(hasCapability(['Diretor de gestão'], 'editar_organizacao')).toBe(true);
    expect(hasCapability(['Gestor de portfólio'], 'editar_organizacao')).toBe(false);
  });

  it('basta um dos papéis da pessoa ter a capacidade', () => {
    expect(hasCapability(['Trader', 'Operações'], 'enviar_arquivo')).toBe(true);
    expect(hasCapability([], 'enviar_arquivo')).toBe(false);
  });
});

describe('rota de escrita com capacidade', () => {
  it('passa quem tem o papel', async () => {
    const response = await request(appFor(['Operações'])).post('/boletas');
    expect(response.status).toBe(201);
  });

  it('recusa com 403 e código estável quem não tem', async () => {
    const response = await request(appFor(['Trader'])).post('/boletas');
    expect(response.status).toBe(403);
    expect(response.body.error).toMatchObject({
      code: 'SEM_PERMISSAO',
      message: 'Seu papel não permite lançar boleta. Fale com o Administrador.',
      details: { capacidade: 'lancar_boleta', papeis: ['Administrador', 'Operações'] },
    });
  });

  it('sem sessão é 401', async () => {
    const response = await request(appFor(null)).post('/boletas');
    expect(response.status).toBe(401);
  });
});
