import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { errorHandler, uploadSingleFile } from '../../api/middlewares';

const createTestApp = () => {
  const testApp = express();
  testApp.post(
    '/envio',
    uploadSingleFile('arquivo', { maxBytes: 64, extensions: ['.xml'] }),
    (req, res) => {
      res.status(201).json({ nome: req.file?.originalname, bytes: req.file?.size });
    },
  );
  testApp.use(errorHandler);
  return testApp;
};

describe('Recebimento de um arquivo (uploadSingleFile)', () => {
  it('entrega o arquivo em memória ao handler', async () => {
    const response = await request(createTestApp())
      .post('/envio')
      .attach('arquivo', Buffer.from('<a/>'), 'carteira.XML');
    expect(response.status).toBe(201);
    expect(response.body).toEqual({ nome: 'carteira.XML', bytes: 4 });
  });

  it('sem arquivo, erro com código estável', async () => {
    const response = await request(createTestApp()).post('/envio').field('outro', 'x');
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('ARQUIVO_AUSENTE');
  });

  it('extensão fora da lista é recusada', async () => {
    const response = await request(createTestApp())
      .post('/envio')
      .attach('arquivo', Buffer.from('a;b'), 'carteira.csv');
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('TIPO_DE_ARQUIVO_INVALIDO');
  });

  it('acima do limite, 413', async () => {
    const response = await request(createTestApp())
      .post('/envio')
      .attach('arquivo', Buffer.alloc(65, 'a'), 'grande.xml');
    expect(response.status).toBe(413);
    expect(response.body.error.code).toBe('ARQUIVO_GRANDE_DEMAIS');
  });

  it('campo com outro nome é envio inválido', async () => {
    const response = await request(createTestApp())
      .post('/envio')
      .attach('documento', Buffer.from('<a/>'), 'carteira.xml');
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('ENVIO_INVALIDO');
  });
});
