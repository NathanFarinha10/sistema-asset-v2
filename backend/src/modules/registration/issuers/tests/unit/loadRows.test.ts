import { describe, expect, it } from 'vitest';

import { toIssuerLoadRows } from '../../utils/loadRows';

const KNOWN_AT = new Date('2026-11-04T13:00:00.000Z');

describe('linhas da carga de emissores', () => {
  it('liga o emissor ao fundo da casa e guarda a fonte do nome', () => {
    let next = 0;
    const rows = toIssuerLoadRows(
      {
        issuers: [
          {
            cnpj: '41778415000178',
            name: 'FII HIGH',
            nameSource: 'sistema_anterior',
            houseFundCnpj: '41778415000178',
            instrumentCount: 15,
          },
          {
            cnpj: '32402502000135',
            name: null,
            nameSource: null,
            houseFundCnpj: null,
            instrumentCount: 20,
          },
        ],
        pendencies: [],
      },
      new Map([['41778415000178', 'fund-1']]),
      { knownAt: KNOWN_AT, newId: () => `id-${++next}` },
    );
    expect(rows.issuers.map((i) => i.cnpj)).toEqual(['41778415000178', '32402502000135']);
    expect(rows.issuerVersions[0]).toMatchObject({
      name: 'FII HIGH',
      houseFundId: 'fund-1',
      fieldSources: {
        name: { fonte: 'sistema_anterior', autor: null, em: KNOWN_AT.toISOString() },
      },
    });
    expect(rows.issuerVersions[1]).toMatchObject({
      name: null,
      houseFundId: null,
      fieldSources: {},
    });
  });
});
