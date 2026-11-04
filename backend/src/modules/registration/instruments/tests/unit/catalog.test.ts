import { describe, expect, it } from 'vitest';

import type { InstrumentSnapshot } from '../../repositories/instrumentRepository';
import { catalogPage, qualityIssues, type CatalogFilter } from '../../utils/catalog';

const instrument = (overrides: Partial<InstrumentSnapshot>): InstrumentSnapshot => ({
  id: 'i1',
  legacyId: null,
  name: 'CRI YES Jundiaí II',
  category: 'cri',
  mold: 'fluxo_programado',
  desk: 'credito',
  issuerCnpj: '08769451000108',
  notes: null,
  fieldSources: {},
  validFrom: new Date('2022-07-01'),
  knownFrom: new Date('2026-11-04'),
  identifiers: [
    {
      kind: 'isin',
      value: 'BRIMWLCRICW3',
      source: 'xml_anbima',
      firstSeenOn: null,
      lastSeenOn: null,
    },
    {
      kind: 'cetip',
      value: '22G0893940',
      source: 'xml_anbima',
      firstSeenOn: null,
      lastSeenOn: null,
    },
  ],
  pendingUnions: [],
  ...overrides,
});

const label = (value: string) => ({
  kind: 'rotulo_fonte',
  value,
  source: 'memoria_de_calculo',
  firstSeenOn: null,
  lastSeenOn: null,
});

const FILTER: CatalogFilter = { page: 1, perPage: 50 };

describe('pendências do cadastro', () => {
  it('papel com código de mercado e sem proposta não tem pendência', () => {
    expect(qualityIssues(instrument({}))).toEqual([]);
  });

  it('só o rótulo da memória não identifica: sem identificador', () => {
    expect(qualityIssues(instrument({ identifiers: [label('cri x')] }))).toEqual([
      'sem_identificador',
    ]);
  });

  it('ser só destino possível de uma proposta não é pendência', () => {
    expect(
      qualityIssues(instrument({ pendingUnions: [{ proposalId: 'p1', role: 'CANDIDATE' }] })),
    ).toEqual([]);
  });

  it('caixa não precisa de identificador', () => {
    expect(qualityIssues(instrument({ category: 'caixa', identifiers: [] }))).toEqual([]);
  });

  it('cota sem CNPJ nem ISIN, numa proposta de união em aberto', () => {
    const quota = instrument({
      category: 'cota_fundo',
      issuerCnpj: null,
      identifiers: [label('warren cash clash')],
      pendingUnions: [{ proposalId: 'p1', role: 'MEMBER' }],
    });
    expect(qualityIssues(quota)).toEqual(['sem_identificador', 'uniao_pendente', 'cota_sem_cnpj']);
  });
});

describe('lista do cadastro', () => {
  const rows = [
    instrument({
      id: 'a',
      name: 'HABT11',
      category: 'cota_fundo',
      desk: 'renda-variavel',
      issuerCnpj: null,
      identifiers: [
        {
          kind: 'isin',
          value: 'BRHABTCTF001',
          source: 'xml_anbima',
          firstSeenOn: null,
          lastSeenOn: null,
        },
      ],
    }),
    instrument({
      id: 'b',
      name: 'Warren Cash Clash',
      category: 'cota_fundo',
      desk: 'renda-variavel',
      issuerCnpj: null,
      identifiers: [label('warren cash clash')],
    }),
    instrument({ id: 'c' }),
  ];

  it('ordena pelo nome e conta as pendências do recorte', () => {
    const page = catalogPage(rows, FILTER);
    expect(page.items.map((i) => i.id)).toEqual(['c', 'a', 'b']);
    expect(page.issueCounts).toEqual({
      com_pendencia: 1,
      sem_identificador: 1,
      uniao_pendente: 0,
      cota_sem_cnpj: 1,
    });
  });

  it('busca pelo nome sem acento e por qualquer identificador', () => {
    expect(catalogPage(rows, { ...FILTER, search: 'jundiai' }).items.map((i) => i.id)).toEqual([
      'c',
    ]);
    expect(catalogPage(rows, { ...FILTER, search: '22G0893940' }).items.map((i) => i.id)).toEqual([
      'c',
    ]);
    expect(catalogPage(rows, { ...FILTER, search: 'brhabt' }).items.map((i) => i.id)).toEqual([
      'a',
    ]);
  });

  it('filtra pelo CNPJ do emissor (a página do emissor)', () => {
    expect(
      catalogPage(rows, { ...FILTER, issuerCnpj: '08769451000108' }).items.map((i) => i.id),
    ).toEqual(['c']);
  });

  it('filtra por mesa, categoria e pendência', () => {
    expect(catalogPage(rows, { ...FILTER, desk: 'credito' }).total).toBe(1);
    expect(catalogPage(rows, { ...FILTER, category: 'cota_fundo' }).total).toBe(2);
    expect(catalogPage(rows, { ...FILTER, issue: 'com_pendencia' }).items.map((i) => i.id)).toEqual(
      ['b'],
    );
  });

  it('pagina, e a página fora do fim cai na última', () => {
    const page = catalogPage(rows, { ...FILTER, perPage: 2, page: 9 });
    expect(page).toMatchObject({ page: 2, totalPages: 2, total: 3 });
    expect(page.items.map((i) => i.id)).toEqual(['b']);
  });
});
