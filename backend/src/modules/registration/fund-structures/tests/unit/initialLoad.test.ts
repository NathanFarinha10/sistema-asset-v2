import { describe, expect, it } from 'vitest';

import { classDisplayName, suggestClassKind } from '../../utils/classes';
import { planFundLoad, type FundLoadDecisions, type LegacyFund } from '../../utils/initialLoad';

const VORTX = { nome: 'VORTX DTVM LTDA', cnpj: '22610500000188' };
const ASSET = { nome: 'HIGH ASSET', cnpj: '45036300000169' };
const GESTAO = '08647754000140';

const NO_DECISIONS: FundLoadDecisions = {
  classOverrides: {},
  ignoredSheetFields: {},
  feesToConfirm: [],
};

const legacyClass = (
  overrides: Partial<LegacyFund['classes'][number]>,
): LegacyFund['classes'][number] => ({
  chave: 'BRXXXXCTF001',
  chave_provisoria: false,
  isin: 'BRXXXXCTF001',
  nomes: ['FUNDO X'],
  fontes: ['xml_anbima'],
  desde: '2025-01-02',
  ate: '2026-09-24',
  pl_ultimo: 100,
  ficha_manual: null,
  ...overrides,
});

const fund = (overrides: Partial<LegacyFund>): LegacyFund => ({
  cnpj: '11111111000111',
  nome_cadastro: null,
  nomes_por_fonte: [
    { nome: 'FUNDO X', fonte: 'xml_anbima', desde: '2025-01-02', ate: '2026-09-24' },
  ],
  prestadores_ultima_carteira: {
    data: '2026-09-24',
    fonte: 'xml_anbima',
    tipo_fundo: '331',
    administrador: VORTX,
    gestor: ASSET,
    custodiante: VORTX,
  },
  ficha_manual: null,
  classes: [legacyClass({})],
  ...overrides,
});

describe('carga inicial de fundos e classes', () => {
  it('o nome do cadastro vale sobre o do arquivo, e os outros ficam como histórico (FIDC HIGH SUB)', () => {
    const plan = planFundLoad(
      [
        fund({
          nome_cadastro: 'Real Estate Related FIDC',
          nomes_por_fonte: [
            {
              nome: 'Real Estate Related FIDC',
              fonte: 'memoria_de_calculo',
              desde: '2024-11-13',
              ate: '2026-09-25',
            },
            { nome: 'FIDC HIGH SUB', fonte: 'xml_anbima', desde: '2026-09-17', ate: '2026-09-17' },
          ],
        }),
      ],
      NO_DECISIONS,
    );
    const [planned] = plan.funds;
    expect(planned.name).toBe('Real Estate Related FIDC');
    expect(planned.nameSource).toBe('ficha');
    expect(planned.labels.map((l) => l.name)).toContain('FIDC HIGH SUB');
  });

  it('sem cadastro, o nome da memória vale sobre o do XML, que trunca', () => {
    const plan = planFundLoad(
      [
        fund({
          nomes_por_fonte: [
            {
              nome: 'HIGH FUNDO DE INVESTIMENTO AGRO - FIAGRO - IMOBILIÁRIO',
              fonte: 'memoria_de_calculo',
              desde: '2022-05-02',
              ate: '2026-09-03',
            },
            { nome: 'FII HIGH AGRO', fonte: 'xml_anbima', desde: '2026-06-01', ate: '2026-06-29' },
          ],
        }),
      ],
      NO_DECISIONS,
    );
    expect(plan.funds[0].name).toBe('HIGH FUNDO DE INVESTIMENTO AGRO - FIAGRO - IMOBILIÁRIO');
  });

  it('a gestora da ficha resolve o fundo sem cabeçalho (BTowers)', () => {
    const plan = planFundLoad(
      [
        fund({
          cnpj: '20132453000189',
          prestadores_ultima_carteira: {
            data: '2026-09-24',
            fonte: 'memoria_de_calculo',
            tipo_fundo: null,
            administrador: { nome: null, cnpj: null },
            gestor: { nome: null, cnpj: null },
            custodiante: { nome: null, cnpj: null },
          },
          ficha_manual: {
            alterado_em: '2026-10-27T17:49:56.676Z',
            alterado_por: null,
            campos: {
              fundName: 'FII BTOWERS',
              managerName: 'HIGH GESTAO',
              managerCnpj: GESTAO,
              fundTypeCode: '1353',
            },
          },
        }),
      ],
      NO_DECISIONS,
    );
    const [btowers] = plan.funds;
    expect(btowers.manager).toEqual({ cnpj: GESTAO, label: 'HIGH GESTAO', resolvedBy: 'ficha' });
    expect(btowers.anbimaTypeCode).toBe('1353');
    expect(btowers.administrator).toBeNull();
    expect(plan.pendencies).toEqual([]);
  });

  it('campos de teste da ficha não entram; taxas a confirmar viram pendência (XEQUE-MATE)', () => {
    const plan = planFundLoad(
      [
        fund({
          cnpj: '43049803000143',
          ficha_manual: {
            alterado_em: '2026-07-23T13:24:35.492Z',
            alterado_por: null,
            campos: {
              taxaAdm: 0.2,
              taxaGestao: 1.8,
              taxaCustodia: 0.05,
              listed: true,
              ticker: 'TEST11',
            },
          },
        }),
      ],
      {
        ...NO_DECISIONS,
        ignoredSheetFields: { '43049803000143': ['listed', 'ticker'] },
        feesToConfirm: ['43049803000143'],
      },
    );
    const [xeque] = plan.funds;
    expect(xeque.ticker).toBeNull();
    expect(xeque.listed).toBeNull();
    expect(xeque.fees).toEqual({ management: null, administration: null, custody: null });
    expect(plan.pendencies).toEqual([
      {
        kind: 'taxas_a_confirmar',
        fundCnpj: '43049803000143',
        fees: { management: 1.8, administration: 0.2, custody: 0.05 },
      },
    ]);
  });

  it('as classes do FII HIGH entram com o tipo decidido, e as zeradas encerram no dia seguinte', () => {
    const plan = planFundLoad(
      [
        fund({
          classes: [
            legacyClass({
              chave: 'BR0E33CTF000',
              isin: 'BR0E33CTF000',
              nomes: ['FII HIGH SENIOR I'],
              ate: '2025-02-07',
              pl_ultimo: 0,
            }),
            legacyClass({
              chave: 'BR0E33CTF018',
              isin: 'BR0E33CTF018',
              nomes: ['FII HIGH SUB'],
              ficha_manual: { tipo: 'senior', alterado_em: '', alterado_por: 'Nathan Farinha' },
            }),
            legacyClass({
              chave: 'BR0E33CTF067',
              isin: 'BR0E33CTF067',
              nomes: ['FII HIGH MZ'],
              desde: '2025-02-07',
              ficha_manual: {
                tipo: 'subordinada',
                alterado_em: '',
                alterado_por: 'Nathan Farinha',
              },
            }),
            legacyClass({
              chave: 'MEMORIA-SENIOR-V',
              chave_provisoria: true,
              isin: null,
              nomes: ['FII HIGH SENIOR V'],
              desde: '2026-07-10',
            }),
          ],
        }),
      ],
      {
        ...NO_DECISIONS,
        classOverrides: {
          BR0E33CTF018: { kind: 'subordinada', name: 'Subordinada' },
          BR0E33CTF067: { kind: 'mezanino', name: 'Mezanino I' },
        },
      },
    );
    const classes = plan.funds[0].classes;
    expect(
      classes.map((c) => [c.name, c.kind, c.kindSource, c.isin, c.provisionalKey, c.validTo]),
    ).toEqual([
      ['Senior I', 'senior', 'nome', 'BR0E33CTF000', null, '2025-02-08'],
      ['Subordinada', 'subordinada', 'decisao', 'BR0E33CTF018', null, null],
      ['Mezanino I', 'mezanino', 'decisao', 'BR0E33CTF067', null, null],
      ['Senior V', 'senior', 'nome', null, 'MEMORIA-SENIOR-V', null],
    ]);
    // O tipo que só veio do nome fica como sugestão, para confirmar.
    expect(plan.pendencies.filter((p) => p.kind === 'tipo_de_classe_sugerido')).toHaveLength(2);
  });

  it('classe chaveada por ISIN de preenchimento não é classe: vira pendência (FIDC HIGH BRAVE)', () => {
    const plan = planFundLoad(
      [
        fund({
          cnpj: '66940344000199',
          classes: [
            legacyClass({
              chave: 'BR0000000000',
              isin: 'BR0000000000',
              nomes: ['FIDC HIGH'],
              desde: '2026-05-29',
              ate: '2026-07-08',
            }),
            legacyClass({
              chave: 'BR0SKGCTF003',
              isin: 'BR0SKGCTF003',
              nomes: ['FIDC HIGH'],
              desde: '2026-07-09',
              ate: '2026-09-25',
            }),
          ],
        }),
      ],
      NO_DECISIONS,
    );
    expect(plan.funds[0].classes.map((c) => [c.isin, c.kind])).toEqual([['BR0SKGCTF003', 'unica']]);
    expect(plan.pendencies).toEqual([
      {
        kind: 'classe_com_isin_de_preenchimento',
        fundCnpj: '66940344000199',
        from: '2026-05-29',
        to: '2026-07-08',
        suggestedClassKey: 'BR0SKGCTF003',
      },
    ]);
  });

  it('gestora achada pelo nome entra, mas fica para confirmar (HIGH Multi)', () => {
    const plan = planFundLoad(
      [
        fund({
          cnpj: '22922145000182',
          prestadores_ultima_carteira: {
            data: '2026-09-23',
            fonte: 'memoria_de_calculo',
            tipo_fundo: null,
            administrador: { nome: 'Vórtx', cnpj: null },
            gestor: { nome: 'High Asset Management', cnpj: null },
            custodiante: { nome: 'Vórtx', cnpj: null },
          },
        }),
        fund({ cnpj: '41778415000178' }),
      ],
      NO_DECISIONS,
    );
    expect(plan.funds[0].manager).toEqual({
      cnpj: ASSET.cnpj,
      label: 'HIGH ASSET',
      resolvedBy: 'nome',
    });
    expect(plan.pendencies).toContainEqual({
      kind: 'gestora_pelo_nome',
      fundCnpj: '22922145000182',
      managerCnpj: ASSET.cnpj,
    });
  });
});

describe('tipo e nome da classe', () => {
  it.each([
    ['FII HIGH SUB', 'subordinada'],
    ['FII HIGH MZ', 'mezanino'],
    ['FII HIGH SENIOR II', 'senior'],
    ['FIDC HIGH', null],
  ])('%s → %s', (name, kind) => {
    expect(suggestClassKind(name)).toBe(kind);
  });

  it('o nome da classe vem do tipo e do ordinal da fonte', () => {
    expect(classDisplayName('senior', 'FII HIGH SENIOR III')).toBe('Senior III');
    expect(classDisplayName('mezanino', 'FII HIGH MZ')).toBe('Mezanino');
    expect(classDisplayName('unica', 'FII BTOWERS')).toBe('Classe única');
  });
});
