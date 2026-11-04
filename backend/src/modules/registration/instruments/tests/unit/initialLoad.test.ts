import { describe, expect, it } from 'vitest';

import {
  planInitialLoad,
  trancheFromName,
  type LegacyAppearance,
  type LegacyInstrument,
} from '../../utils/initialLoad';

const FII_HIGH = '41778415000178';

const appearance = (overrides: Partial<LegacyAppearance>): LegacyAppearance => ({
  fonte: 'xml_anbima',
  classe_anbima: 'titprivado',
  descricao: 'x',
  isin: null,
  codigo: null,
  emissor_cnpj: null,
  posicoes: 1,
  desde: '2026-05-04',
  ate: '2026-05-04',
  ...overrides,
});

const legacy = (
  id: string,
  nome: string,
  categoria: string,
  aparicoes: Partial<LegacyAppearance>[],
  emissor_cnpj: string | null = null,
): LegacyInstrument => ({
  id_sistema_anterior: id,
  nome,
  categoria,
  emissor_cnpj,
  criado_em: '2026-11-03T18:47:45.045Z',
  alterado_por: null,
  aparicoes: aparicoes.map(appearance),
});

const DECISIONS = {
  ignoredSheetNames: ['CRI Teste 1'],
  houseClassIsins: ['BR0E33CTF018', 'BR0E33CTF067'],
};

describe('emissor do instrumento (regra de dado 3)', () => {
  it('o CNPJ que só o XML trouxe não se perde porque a memória veio vazia (CCI 21E00620202)', () => {
    const plan = planInitialLoad(
      [
        legacy('cci', 'CCI 21E00620202', 'cci', [
          { fonte: 'memoria_de_calculo', descricao: 'CCI 21E00620202', posicoes: 171 },
          { codigo: '21E00620202', emissor_cnpj: '32402502000135', posicoes: 1 },
        ]),
      ],
      DECISIONS,
    );
    expect(plan.instruments[0]).toMatchObject({
      issuerCnpj: '32402502000135',
      issuerSource: 'xml_anbima',
    });
  });

  it('a cota com CNPJ só no XML não é "cota sem CNPJ"', () => {
    const plan = planInitialLoad(
      [
        legacy('beyond', 'Beyond', 'cota_fundo', [
          {
            fonte: 'memoria_de_calculo',
            classe_anbima: 'cotas',
            descricao: 'Beyond',
            posicoes: 466,
          },
          {
            classe_anbima: 'cotas',
            descricao: 'Beyond',
            emissor_cnpj: '68239245000100',
            posicoes: 1,
          },
        ]),
      ],
      DECISIONS,
    );
    expect(plan.instruments[0].issuerCnpj).toBe('68239245000100');
    expect(plan.pendencies).toEqual([]);
  });

  it('CNPJs diferentes entre fontes não se resolvem sozinhos', () => {
    const plan = planInitialLoad(
      [
        legacy('x', 'CRI X', 'cri', [
          { emissor_cnpj: '11111111000111' },
          { fonte: 'memoria_de_calculo', emissor_cnpj: '22222222000122' },
        ]),
      ],
      DECISIONS,
    );
    expect(plan.instruments[0].issuerCnpj).toBeNull();
    expect(plan.pendencies).toContainEqual({
      kind: 'conflito_de_emissor',
      legacyId: 'x',
      cnpjs: ['11111111000111', '22222222000122'],
    });
  });
});

describe('carga inicial do cadastro de instrumentos', () => {
  it('papel com duas chaves vira um instrumento com ISIN e ticker (HABT11)', () => {
    const plan = planInitialLoad(
      [
        legacy('habt', 'HABT11', 'cota_fundo', [
          {
            classe_anbima: 'acoes',
            descricao: 'HABT11',
            isin: 'BRHABTCTF001',
            codigo: 'HABT11',
            posicoes: 37,
          },
          {
            fonte: 'memoria_de_calculo',
            classe_anbima: 'acoes',
            descricao: 'HABT11',
            codigo: 'HABT11',
            desde: '2021-05-31',
            ate: '2021-06-02',
          },
        ]),
      ],
      DECISIONS,
    );
    expect(plan.instruments).toHaveLength(1);
    const [habt] = plan.instruments;
    expect(habt.identifiers.map((i) => `${i.kind}:${i.value}`)).toEqual([
      'isin:BRHABTCTF001',
      'ticker:HABT11',
    ]);
    expect(habt.identifiers.find((i) => i.kind === 'ticker')?.firstSeen).toBe('2021-05-31');
    expect(habt.provenance).toEqual({
      source: 'sistema_anterior',
      createdAt: '2026-11-03T18:47:45.045Z',
      author: null,
    });
  });

  it('título público ganha nome gerado; as grafias genéricas viram operação de caixa', () => {
    const plan = planInitialLoad(
      [
        legacy('ltn', '100000 (compromissada)', 'titulo_publico', [
          { classe_anbima: 'titpublico', isin: 'BRSTNCLTN8L4', codigo: '100000' },
        ]),
        legacy('lft', 'LFT REF 01/09/2026', 'titulo_publico', [
          {
            fonte: 'memoria_de_calculo',
            classe_anbima: 'titpublico',
            descricao: 'LFT REF 01/09/2026',
          },
        ]),
        legacy('repo', 'Operações Compromissadas', 'titulo_publico', [
          {
            fonte: 'memoria_de_calculo',
            classe_anbima: 'titpublico',
            descricao: 'Operações Compromissadas',
          },
        ]),
      ],
      DECISIONS,
    );
    expect(plan.instruments.map((i) => i.name)).toEqual(['LTN (BRSTNCLTN8L4)', 'LFT 01/09/2026']);
    expect(plan.instruments.every((i) => !i.identifiers.some((id) => id.value === '100000'))).toBe(
      true,
    );
    expect(plan.cashOperations).toEqual([{ legacyId: 'repo', label: 'Operações Compromissadas' }]);
  });

  it('o nome da ficha de teste não entra; o ISIN suspeito vira pendência (CRI 09H00003977-)', () => {
    const plan = planInitialLoad(
      [
        legacy(
          'cri',
          'CRI Teste 1',
          'credito_outro',
          [
            {
              descricao: '09H00003977-',
              isin: 'BR0E33CTF018',
              codigo: '09H00003977-',
              posicoes: 87,
            },
          ],
          FII_HIGH,
        ),
      ],
      DECISIONS,
    );
    const [cri] = plan.instruments;
    expect(cri.name).toBe('09H00003977-');
    expect(cri.identifiers.map((i) => `${i.kind}:${i.value}`)).toEqual(['cetip:09H00003977']);
    expect(plan.pendencies).toEqual([
      { kind: 'isin_suspeito_descartado', legacyId: 'cri', isin: 'BR0E33CTF018' },
    ]);
  });

  it('lotes de mesmo ticker e ISINs diferentes ficam separados, sem conflito (IFCM1)', () => {
    const plan = planInitialLoad(
      [
        legacy('l1', 'IFCM1', 'acao', [
          { classe_anbima: 'acoes', isin: 'BRIFCMD07OR0', codigo: 'IFCM1' },
        ]),
        legacy('l2', 'IFCM1', 'acao', [
          { classe_anbima: 'acoes', isin: 'BRIFCMD08OR8', codigo: 'IFCM1' },
        ]),
      ],
      DECISIONS,
    );
    expect(plan.instruments.map((i) => i.identifiers.map((id) => id.kind))).toEqual([
      ['isin'],
      ['isin'],
    ]);
    expect(plan.sharedCodes).toEqual([{ kind: 'ticker', value: 'IFCM1', legacyIds: ['l1', 'l2'] }]);
    expect(plan.pendencies).toEqual([]);
  });

  it('o mesmo rótulo com outra caixa vira proposta de união, não união', () => {
    const plan = planInitialLoad(
      [
        legacy('w1', 'WARREN CASH CLASH', 'cota_fundo', [
          { fonte: 'memoria_de_calculo', classe_anbima: 'cotas', descricao: 'WARREN CASH CLASH' },
        ]),
        legacy('w2', 'Warren Cash Clash', 'cota_fundo', [
          { fonte: 'memoria_de_calculo', classe_anbima: 'cotas', descricao: 'Warren Cash Clash' },
        ]),
      ],
      DECISIONS,
    );
    expect(plan.instruments).toHaveLength(2);
    expect(plan.unionProposals).toContainEqual({
      targetLegacyId: null,
      legacyIds: ['w1', 'w2'],
      reason: 'mesmo_rotulo',
      candidates: [],
    });
    expect(plan.pendencies.filter((p) => p.kind === 'cota_sem_cnpj')).toHaveLength(2);
  });

  it('nomes de memória das classes do FII HIGH saem como propostas para o analista', () => {
    const quota = (id: string, name: string, isin: string | null = null) =>
      legacy(
        id,
        name,
        'cota_fii',
        [
          {
            fonte: isin ? 'xml_anbima' : 'memoria_de_calculo',
            classe_anbima: 'cotas',
            descricao: name,
            isin,
          },
        ],
        FII_HIGH,
      );
    const plan = planInitialLoad(
      [
        quota('mz', 'FII HIGH MEZA', 'BR0E33CTF067'),
        quota('mz-mem', 'FII HIGH - Mezanino 1'),
        quota('s2', 'FII HIGH - Senior 2', 'BR0E33CTF026'),
        quota('s2-mem', 'HIGH FII SR II'),
        quota('s5a', 'FII HIGH - Senior 5'),
        quota('s5b', 'HIGH FII SRV'),
        quota('sr', 'HIGH FII – COTA SENIOR'),
      ],
      DECISIONS,
    );
    expect(plan.unionProposals).toEqual([
      {
        targetLegacyId: 'mz',
        legacyIds: ['mz', 'mz-mem'],
        reason: 'mesma_classe_pelo_nome',
        candidates: [],
      },
      {
        targetLegacyId: 's2',
        legacyIds: ['s2', 's2-mem'],
        reason: 'mesma_classe_pelo_nome',
        candidates: [],
      },
      {
        targetLegacyId: null,
        legacyIds: ['s5a', 's5b'],
        reason: 'mesma_classe_pelo_nome',
        candidates: [],
      },
      {
        targetLegacyId: null,
        legacyIds: ['sr'],
        reason: 'classe_a_confirmar',
        candidates: ['mz', 's2'],
      },
    ]);
  });
});

describe('classe sugerida pelo nome da cota', () => {
  it.each([
    ['FII HIGH - Mezanino 1', 'mezanino'],
    ['HIGH FUNDO DE INVEST IMOBIL MEZA', 'mezanino'],
    ['FII HIGH SUB', 'subordinada'],
    ['HIGH FII SR II', 'senior-2'],
    ['HIGH FII SR III', 'senior-3'],
    ['HIGH FII SRV', 'senior-5'],
    ['FII HIGH - Senior 5', 'senior-5'],
    ['FII HIGH SENIOR IV', 'senior-4'],
    ['HIGH FII – COTA SENIOR', 'senior'],
    ['WARREN CASH CLASH', null],
  ])('%s → %s', (name, expected) => {
    expect(trancheFromName(name)).toBe(expected);
  });
});
