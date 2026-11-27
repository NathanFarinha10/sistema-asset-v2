import { describe, expect, it } from 'vitest';

import type { FundSnapshot } from '../../repositories/fundReadRepository';
import { listFundsQuerySchema } from '../../schemas/fundSchemas';
import { fundCatalog, fundIssues, isClassClosed } from '../../utils/fundCatalog';
import { emptyClassSheet, emptyFundSheet } from '../../utils/fundSheet';

const ASSET = '45036300000169';

const fund = (overrides: Partial<FundSnapshot>): FundSnapshot => ({
  id: 'f1',
  cnpj: '41778415000178',
  name: 'FII HIGH',
  anbimaTypeCode: '1353',
  managerCnpj: ASSET,
  managerName: 'HIGH ASSET',
  administratorCnpj: '22610500000188',
  administratorName: 'VORTX DTVM LTDA',
  custodianCnpj: null,
  custodianName: null,
  listed: null,
  listingVenue: null,
  ticker: null,
  portfolioManagerUserId: null,
  condominium: null,
  managementFee: null,
  administrationFee: null,
  custodyFee: null,
  auditorCnpj: null,
  auditorName: null,
  registrarCnpj: null,
  registrarName: null,
  distributorCnpj: null,
  distributorName: null,
  applicationQuotaDays: null,
  applicationSettlementDays: null,
  redemptionQuotaDays: null,
  redemptionSettlementDays: null,
  termsDayCount: null,
  sheet: emptyFundSheet(),
  fieldSources: {},
  validFrom: new Date('2022-11-04'),
  knownFrom: new Date('2026-11-04'),
  labels: [{ value: 'FII HIGH SUB', source: 'xml_anbima', firstSeenOn: null, lastSeenOn: null }],
  classes: [
    {
      id: 'c1',
      legacyKey: 'BR0E33CTF000',
      name: 'Senior I',
      kind: 'senior',
      kindSource: 'decisao',
      validFrom: new Date('2022-11-04'),
      validTo: new Date('2025-02-08'),
      managementFee: null,
      administrationFee: null,
      custodyFee: null,
      sheet: emptyClassSheet(),
      identifiers: [{ kind: 'isin', value: 'BR0E33CTF000', source: 'sistema_anterior' }],
    },
  ],
  ...overrides,
});

describe('pendências do fundo', () => {
  it('fundo completo não tem pendência', () => {
    expect(fundIssues(fund({}))).toEqual([]);
  });

  it('sem gestora, com tipo de classe só pelo nome e sem tipo ANBIMA (HIGH Multi)', () => {
    const multi = fund({
      managerCnpj: null,
      anbimaTypeCode: null,
      classes: [{ ...fund({}).classes[0], kindSource: 'nome' }],
    });
    expect(fundIssues(multi)).toEqual([
      'sem_gestora',
      'tipo_de_classe_sugerido',
      'sem_tipo_anbima',
    ]);
  });
});

describe('classe encerrada', () => {
  it('encerra no dia do fim, que é o dia seguinte ao último', () => {
    const senior = { validTo: new Date('2025-02-08T00:00:00.000Z') };
    expect(isClassClosed(senior, new Date('2025-02-07T23:59:59.000Z'))).toBe(false);
    expect(isClassClosed(senior, new Date('2025-02-08T00:00:00.000Z'))).toBe(true);
    expect(isClassClosed({ validTo: null }, new Date())).toBe(false);
  });
});

describe('lista de fundos', () => {
  const rows = [
    fund({}),
    fund({
      id: 'f2',
      cnpj: '22922145000182',
      name: 'HIGH MULTIESTRATÉGIA FIF',
      anbimaTypeCode: null,
      labels: [],
    }),
    fund({
      id: 'f3',
      cnpj: '53866872000101',
      name: 'DAMA',
      managerCnpj: '08647754000140',
      labels: [],
    }),
  ];

  it('ordena pelo nome e conta as pendências', () => {
    const result = fundCatalog(rows, {});
    expect(result.items.map((f) => f.id)).toEqual(['f3', 'f1', 'f2']);
    expect(result.issueCounts.com_pendencia).toBe(1);
  });

  it('busca por CNPJ com pontuação, por nome numa fonte e por ISIN de classe', () => {
    expect(fundCatalog(rows, { search: '22.922.145/0001-82' }).items.map((f) => f.id)).toEqual([
      'f2',
    ]);
    expect(fundCatalog(rows, { search: 'high sub' }).items.map((f) => f.id)).toEqual(['f1']);
    expect(fundCatalog(rows, { search: 'BR0E33CTF000' }).items.map((f) => f.id)).toContain('f1');
  });

  it('filtra pela gestora e pela pendência', () => {
    expect(fundCatalog(rows, { managerCnpj: '08647754000140' }).items.map((f) => f.id)).toEqual([
      'f3',
    ]);
    expect(fundCatalog(rows, { issue: 'sem_tipo_anbima' }).items.map((f) => f.id)).toEqual(['f2']);
  });
});

describe('query da lista de fundos', () => {
  it('aceita a gestora pelo CNPJ sem pontuação, e só assim', () => {
    expect(listFundsQuerySchema.safeParse({ gestora: ASSET }).success).toBe(true);
    expect(listFundsQuerySchema.safeParse({ gestora: '45.036.300/0001-69' }).success).toBe(false);
    expect(listFundsQuerySchema.safeParse({ pendencia: 'qualquer' }).success).toBe(false);
  });
});
