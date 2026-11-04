import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { errorHandler, validateRequest } from '../../api/middlewares';

const createTestApp = () => {
  const testApp = express();

  testApp.use(express.json());
  testApp.post(
    '/usuarios/:usuario_id',
    validateRequest({
      params: z.object({
        usuario_id: z.uuid(),
      }),
      body: z.object({
        nome: z.string().min(1),
        idade: z.coerce.number().int().positive(),
      }),
    }),
    (req, res) => {
      res.status(201).json({
        usuario_id: req.params.usuario_id,
        nome: req.body.nome,
        idade: req.body.idade,
      });
    },
  );

  testApp.use(errorHandler);

  return testApp;
};

describe('Request validation middleware integration', () => {
  it('should expose parsed request data to route handlers', async () => {
    const response = await request(createTestApp())
      .post('/usuarios/8dc8f5fc-aefb-4dd9-8d95-7aa7e35f0fa4')
      .send({
        nome: 'Maria',
        idade: '32',
      });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      usuario_id: '8dc8f5fc-aefb-4dd9-8d95-7aa7e35f0fa4',
      nome: 'Maria',
      idade: 32,
    });
  });

  it('should forward Zod validation failures to the global error handler', async () => {
    const response = await request(createTestApp()).post('/usuarios/usuario-invalido').send({
      nome: '',
      idade: -1,
    });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      success: false,
      error: {
        code: 'REQUEST_VALIDATION_ERROR',
        message: 'Dados da requisição inválidos',
        statusCode: 400,
        path: '/usuarios/usuario-invalido',
        method: 'POST',
        timestamp: expect.any(String),
        details: expect.arrayContaining([
          expect.objectContaining({
            segmento: 'params',
            campo: 'usuario_id',
          }),
          expect.objectContaining({
            segmento: 'body',
            campo: 'nome',
          }),
          expect.objectContaining({
            segmento: 'body',
            campo: 'idade',
          }),
        ]),
      },
    });
  });
});
