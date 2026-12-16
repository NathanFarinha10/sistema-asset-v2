import { describe, expect, it } from 'vitest';

import { fundIdsOfRequest } from './guardFundScope';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';

describe('os ids de fundo que a requisição cita', () => {
  it('lê só os lugares declarados', () => {
    const source = { params: { id: A, other: B }, query: { fundo: B }, body: { fundo_id: A } };
    expect(fundIdsOfRequest(source, { params: ['id'] })).toEqual([A]);
    expect(fundIdsOfRequest(source, { query: ['fundo'], body: ['fundo_id'] })).toEqual([B, A]);
    expect(fundIdsOfRequest(source, {})).toEqual([]);
  });

  it('aceita lista separada por vírgula e lista de valores, sem repetir', () => {
    const source = { query: { fundos: `${A}, ${B},${A}` }, body: { ids: [A, B] } };
    expect(fundIdsOfRequest(source, { query: ['fundos'], body: ['ids'] })).toEqual([A, B]);
  });

  it('ignora o que não é uuid: quem recusa é o Zod da rota', () => {
    const source = { params: { id: 'nao-e-uuid' }, query: { fundo: 12 }, body: null };
    expect(
      fundIdsOfRequest(source, { params: ['id'], query: ['fundo'], body: ['fundo_id'] }),
    ).toEqual([]);
  });
});
