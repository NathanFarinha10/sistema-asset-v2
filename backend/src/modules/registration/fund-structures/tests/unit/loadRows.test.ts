import { describe, expect, it } from 'vitest';

import { planFundsFromExport } from '../../services/fundLoadService';
import type { FundLoadPlan, LegacyFund, PlannedFund } from '../../utils/initialLoad';
import { knownNamesFromFunds, toFundLoadRows } from '../../utils/loadRows';

const KNOWN_AT = new Date('2026-11-04T13:00:00.000Z');
const counter = () => {
  let next = 0;
  return () => `id-${++next}`;
};

const plannedFund = (overrides: Partial<PlannedFund>): PlannedFund => ({
  cnpj: '41778415000178',
  name: 'FII HIGH',
  nameSource: 'ficha',
  anbimaTypeCode: '1353',
  manager: { cnpj: '45036300000169', label: 'HIGH ASSET', resolvedBy: 'carteira' },
  administrator: { cnpj: '22610500000188', name: 'VORTX DTVM LTDA' },
  custodian: { cnpj: '22610500000188', name: 'VORTX DTVM' },
  listed: null,
  ticker: null,
  condominium: null,
  fees: { management: null, administration: null, custody: null },
  labels: [{ source: 'xml_anbima', name: 'FII HIGH SUB', from: '2026-05-04', to: '2026-08-27' }],
  validFrom: '2022-11-04',
  fieldSources: {},
  classes: [
    {
      legacyKey: 'BR0E33CTF000',
      kind: 'senior',
      kindSource: 'decisao',
      name: 'Senior I',
      isin: 'BR0E33CTF000',
      provisionalKey: null,
      labels: [{ source: 'memoria_de_calculo', name: 'FII HIGH SENIOR I' }],
      validFrom: '2022-11-04',
      validTo: '2025-02-08',
    },
    {
      legacyKey: 'MEMORIA-SENIOR-V',
      kind: 'senior',
      kindSource: 'decisao',
      name: 'Senior V',
      isin: null,
      provisionalKey: 'MEMORIA-SENIOR-V',
      labels: [{ source: 'memoria_de_calculo+xml_anbima', name: 'FII HIGH SENIOR V' }],
      validFrom: '2026-07-10',
      validTo: null,
    },
  ],
  ...overrides,
});

describe('linhas da carga de fundos', () => {
  it('fundo, versão, nome por fonte e classes com identificadores e encerramento', () => {
    const plan: FundLoadPlan = { funds: [plannedFund({})], pendencies: [] };
    const rows = toFundLoadRows(plan, { knownAt: KNOWN_AT, newId: counter() });

    expect(rows.funds).toEqual([{ id: 'id-1', cnpj: '41778415000178' }]);
    expect(rows.fundVersions[0]).toMatchObject({
      fundId: 'id-1',
      name: 'FII HIGH',
      managerCnpj: '45036300000169',
      managerName: 'HIGH ASSET',
      administratorName: 'VORTX DTVM LTDA',
      validFrom: new Date('2022-11-04T00:00:00.000Z'),
      knownFrom: KNOWN_AT,
    });
    expect(rows.fundIdentifiers.map((i) => [i.kind, i.value, i.source])).toEqual([
      ['rotulo_fonte', 'FII HIGH SUB', 'xml_anbima'],
    ]);
    expect(
      rows.classVersions.map((c) => [
        c.name,
        c.kind,
        c.validTo?.toISOString().slice(0, 10) ?? null,
      ]),
    ).toEqual([
      ['Senior I', 'senior', '2025-02-08'],
      ['Senior V', 'senior', null],
    ]);
    expect(rows.classIdentifiers.map((i) => [i.kind, i.value, i.source])).toEqual([
      ['isin', 'BR0E33CTF000', 'sistema_anterior'],
      ['rotulo_fonte', 'FII HIGH SENIOR I', 'memoria_de_calculo'],
      ['chave_provisoria', 'MEMORIA-SENIOR-V', 'memoria_de_calculo'],
      ['rotulo_fonte', 'FII HIGH SENIOR V', 'sistema_anterior'],
    ]);
  });
});

describe('nomes conhecidos para os emissores', () => {
  it('o fundo da casa vale sobre o prestador; entre prestadores, o nome mais completo', () => {
    const legacy = [
      {
        cnpj: '41778415000178',
        prestadores_ultima_carteira: {
          data: '2026-09-23',
          fonte: 'memoria_de_calculo',
          tipo_fundo: null,
          administrador: { nome: 'VORTX DTVM LTDA', cnpj: '22610500000188' },
          gestor: { nome: 'HIGH ASSET', cnpj: '45036300000169' },
          custodiante: { nome: 'VORTX DTVM', cnpj: '22610500000188' },
        },
      },
    ] as LegacyFund[];
    const names = knownNamesFromFunds({ funds: [plannedFund({})], pendencies: [] }, legacy);
    expect(names.get('41778415000178')).toEqual({ name: 'FII HIGH', source: 'cadastro de fundos' });
    expect(names.get('22610500000188')).toEqual({
      name: 'VORTX DTVM LTDA',
      source: 'prestador de fundo',
    });
  });
});

describe('a exportação de fundos passa pelo Zod', () => {
  it('recusa arquivo fora do formato', () => {
    expect(() => planFundsFromExport([{ cnpj: '123' }])).toThrow();
    expect(() => planFundsFromExport([])).toThrow();
  });
});
