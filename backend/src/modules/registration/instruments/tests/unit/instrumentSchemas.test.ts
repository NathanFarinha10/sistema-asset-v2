import { describe, expect, it } from 'vitest';

import {
  listInstrumentsQuerySchema,
  listUnionProposalsQuerySchema,
} from '../../schemas/instrumentSchemas';

describe('query da lista de instrumentos', () => {
  it('aplica os padrões', () => {
    expect(listInstrumentsQuerySchema.parse({})).toEqual({ pagina: 1, por_pagina: 100 });
  });

  it('aceita o contexto da URL e os filtros válidos', () => {
    const query = listInstrumentsQuerySchema.parse({
      data: '2026-09-30',
      conhecido: '2026-10-01',
      mesa: 'real-estate',
      categoria: 'participacao',
      pendencia: 'com_pendencia',
      pagina: '2',
    });
    expect(query).toMatchObject({ categoria: 'participacao', pagina: 2 });
    // A mesa saiu do contrato: o filtro antigo é ignorado, e não recusado.
    expect(query).not.toHaveProperty('mesa');
  });

  it('recusa categoria, pendência e data fora do catálogo', () => {
    expect(listInstrumentsQuerySchema.safeParse({ categoria: 'bond' }).success).toBe(false);
    expect(listInstrumentsQuerySchema.safeParse({ pendencia: 'qualquer' }).success).toBe(false);
    expect(listInstrumentsQuerySchema.safeParse({ data: '30/09/2026' }).success).toBe(false);
  });
});

describe('query das propostas de união', () => {
  it('lista as pendentes por padrão', () => {
    expect(listUnionProposalsQuerySchema.parse({})).toEqual({ situacao: 'pendente' });
  });
});
