import { describe, expect, it } from 'vitest';

import type { IssuerSnapshot } from '../../repositories/issuerReadRepository';
import { listIssuersQuerySchema } from '../../schemas/issuerSchemas';
import { issuerCatalog } from '../../utils/issuerCatalog';

const issuer = (overrides: Partial<IssuerSnapshot>): IssuerSnapshot => ({
  id: 'i1',
  cnpj: '41778415000178',
  name: 'FII HIGH',
  nameSource: 'sistema_anterior',
  houseFundId: 'f1',
  group: null,
  sector: null,
  publicRating: null,
  ratingAgency: null,
  ratingDate: null,
  fieldSources: {},
  validFrom: new Date('2026-11-04'),
  knownFrom: new Date('2026-11-04'),
  instrumentCount: 15,
  ...overrides,
});

const rows = [
  issuer({ id: 'a', cnpj: '32402502000135', name: null, houseFundId: null, instrumentCount: 20 }),
  issuer({ id: 'b' }),
  issuer({
    id: 'c',
    cnpj: '22610500000188',
    name: 'VORTX DTVM LTDA',
    houseFundId: null,
    instrumentCount: 12,
  }),
  issuer({ id: 'd', cnpj: '09215250000113', name: null, houseFundId: null, instrumentCount: 1 }),
];

describe('lista de emissores', () => {
  it('nomeados primeiro, pelo nome; sem nome, pelo número de papéis', () => {
    const result = issuerCatalog(rows, {});
    expect(result.items.map((i) => i.id)).toEqual(['b', 'c', 'a', 'd']);
    expect(result.issueCounts).toEqual({ com_pendencia: 2, sem_nome: 2 });
  });

  it('busca por nome ou por CNPJ com pontuação', () => {
    expect(issuerCatalog(rows, { search: 'vortx' }).items.map((i) => i.id)).toEqual(['c']);
    expect(issuerCatalog(rows, { search: '32.402.502/0001-35' }).items.map((i) => i.id)).toEqual([
      'a',
    ]);
  });

  it('o filtro de pendência mostra só os sem nome', () => {
    expect(issuerCatalog(rows, { issue: 'sem_nome' }).items.map((i) => i.id)).toEqual(['a', 'd']);
  });

  it('a query recusa pendência fora do catálogo', () => {
    expect(listIssuersQuerySchema.safeParse({ pendencia: 'sem_nome' }).success).toBe(true);
    expect(listIssuersQuerySchema.safeParse({ pendencia: 'outra' }).success).toBe(false);
  });
});
