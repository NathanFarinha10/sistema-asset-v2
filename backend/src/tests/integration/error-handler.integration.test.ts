import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { errorHandler } from '../../api/middlewares';
import { app } from '../../api/app';
import { AppError } from '../../shared/errors';

describe('Error handler integration', () => {
  it('should standardize not found errors from the app', async () => {
    const response = await request(app).get('/rota-inexistente');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      error: {
        code: 'ROUTE_NOT_FOUND',
        message: 'Rota não encontrada',
        statusCode: 404,
        path: '/rota-inexistente',
        method: 'GET',
        timestamp: expect.any(String),
        details: {
          path: '/rota-inexistente',
          method: 'GET',
        },
      },
    });
  });

  it('should preserve intentional AppError metadata', async () => {
    const testApp = express();

    testApp.get('/intentional-error', () => {
      throw new AppError('Dados inválidos', 422, {
        code: 'VALIDATION_ERROR',
        details: {
          field: 'email',
        },
      });
    });

    testApp.use(errorHandler);

    const response = await request(testApp).get('/intentional-error');

    expect(response.status).toBe(422);
    expect(response.body).toEqual({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Dados inválidos',
        statusCode: 422,
        path: '/intentional-error',
        method: 'GET',
        timestamp: expect.any(String),
        details: {
          field: 'email',
        },
      },
    });
  });

  it('should standardize unexpected errors without leaking internals', async () => {
    const testApp = express();

    testApp.get('/unexpected-error', () => {
      throw new Error('database password leaked');
    });

    testApp.use(errorHandler);

    const response = await request(testApp).get('/unexpected-error');

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      success: false,
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Erro interno do servidor',
        statusCode: 500,
        path: '/unexpected-error',
        method: 'GET',
        timestamp: expect.any(String),
      },
    });
  });

  it('não vaza mensagem original, credenciais ou stack trace em erros inesperados', async () => {
    const testApp = express();

    testApp.get('/sensitive-error', () => {
      throw new Error(
        'CONN failed: postgres://admin:supersecretpassword@db.internal:5432/highpar_crm',
      );
    });

    testApp.use(errorHandler);

    const response = await request(testApp).get('/sensitive-error');

    expect(response.status).toBe(500);
    expect(response.headers['content-type']).toMatch(/application\/json/);

    const raw = JSON.stringify(response.body);
    expect(raw).not.toContain('supersecretpassword');
    expect(raw).not.toContain('postgres://');
    expect(raw).not.toContain('CONN failed');
    expect(raw).not.toContain('db.internal');
    expect(response.body.error).not.toHaveProperty('stack');
    expect(response.body.error.message).toBe('Erro interno do servidor');
  });
});
