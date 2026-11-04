import { describe, expect, it } from 'vitest';

import type { AnbimaFundBlock } from '../../types/anbima.types';
import { parseAnbimaFile, type ParsedFund } from '../../utils/anbima/parser';
import { buildPositionDraft, type RegistrySnapshot } from '../../utils/positionDraft';

import { xml, type XmlOptions } from './anbimaXml';

const FII_HIGH = '41778415000178';
const BRAVE = '66940344000199';

const registry: RegistrySnapshot = {
  fundsByCnpj: new Map([
    [
      FII_HIGH,
      {
        fundId: 'f-high',
        classes: [
          { classId: 'c-sub', isins: ['BR0E33CTF018'] },
          { classId: 'c-mz', isins: ['BR0E33CTF067'] },
        ],
      },
    ],
    [BRAVE, { fundId: 'f-brave', classes: [{ classId: 'c-brave', isins: ['BR0SKGCTF003'] }] }],
  ]),
  correspondence: {
    owners: new Map([
      ['isin|BRIMWLCRICW3', 'i-cri'],
      ['cetip|22G0893940', 'i-cri'],
      ['ticker|PETR4', 'i-petr'],
      ['isin|BRPETRACNOR9', 'i-petr'],
      ['cetip|09H00003977', 'i-mz'],
    ]),
    isinsOf: new Map([
      ['i-cri', new Set(['BRIMWLCRICW3'])],
      ['i-petr', new Set(['BRPETRACNOR9'])],
    ]),
  },
  houseClassIsins: new Set(['BR0E33CTF018', 'BR0E33CTF067', 'BR0SKGCTF003']),
};

function draftOf(opts: XmlOptions) {
  const result = parseAnbimaFile(xml(opts));
  if (result.status !== 'lido') throw new Error('esperava um arquivo lido');
  const [fund] = result.funds;
  if (!fund.block) throw new Error('esperava o bloco do fundo');
  return buildPositionDraft(fund as ParsedFund & { block: AnbimaFundBlock }, registry);
}

const cri = {
  block: 'titprivado' as const,
  body: '<isin>BRIMWLCRICW3</isin><codativo>22G0893940</codativo><valorfindisp>100</valorfindisp>',
};

describe('carteira do administrador montada a partir do arquivo', () => {
  it('fundo, classe e linhas casados: publicada, com o instrumento em cada linha', () => {
    const draft = draftOf({
      cnpj: FII_HIGH,
      isin: 'BR0E33CTF018',
      dtposicao: '20260504',
      patliq: 100,
      valorativos: 100,
      quantidade: 100,
      lines: [
        cri,
        { block: 'caixa', body: '<isininstituicao>BRISIN</isininstituicao><saldo>0</saldo>' },
      ],
    });
    expect(draft).toMatchObject({
      fundId: 'f-high',
      classId: 'c-sub',
      classMatch: 'isin',
      status: 'publicada',
      positionDate: '2026-05-04',
      reconciled: true,
      issues: [],
    });
    expect(draft.lines.map((line) => [line.block, line.instrumentId, line.exposure])).toEqual([
      ['titprivado', 'i-cri', 'propria'],
      ['caixa', null, 'propria'],
    ]);
  });

  it('MZ do FII HIGH: a linha com o ISIN da SUB é participação intra-fundo, e o ISIN da casa não identifica o CRI', () => {
    const draft = draftOf({
      cnpj: FII_HIGH,
      isin: 'BR0E33CTF067',
      patliq: 90896526.23,
      valorativos: 90896526.23,
      quantidade: 90896526.23,
      lines: [
        {
          block: 'titprivado',
          body: '<isin>BR0E33CTF018</isin><codativo>09H00003977-</codativo><cnpjemissor>41778415000178</cnpjemissor><valorfindisp>90896526.23</valorfindisp>',
        },
      ],
    });
    expect(draft.classId).toBe('c-mz');
    expect(draft.lines[0]).toMatchObject({
      exposure: 'participacao_intra_fundo',
      instrumentId: 'i-mz',
    });
  });

  it('BRAVE com ISIN de preenchimento no período decidido: casa pela decisão', () => {
    const draft = draftOf({
      cnpj: BRAVE,
      isin: 'BR0000000000',
      dtposicao: '20260601',
      patliq: 1,
      valorativos: 1,
    });
    expect(draft).toMatchObject({ classId: 'c-brave', classMatch: 'decisao', status: 'publicada' });
    expect(draft.classDecision?.classIsin).toBe('BR0SKGCTF003');
  });

  it('ISIN de preenchimento fora da decisão: pendente, com o motivo', () => {
    const draft = draftOf({
      cnpj: BRAVE,
      isin: 'BR0000000000',
      dtposicao: '20260901',
      patliq: 1,
      valorativos: 1,
    });
    expect(draft).toMatchObject({
      classId: null,
      classMatch: 'isin_de_preenchimento',
      status: 'pendente',
    });
    expect(draft.issues).toEqual([
      { kind: 'classe_nao_casada', reason: 'isin_de_preenchimento', headerIsin: 'BR0000000000' },
    ]);
  });

  it('fundo que o cadastro não conhece: pendente', () => {
    const draft = draftOf({ cnpj: '11111111000191', patliq: 1, valorativos: 1 });
    expect(draft).toMatchObject({
      fundId: null,
      status: 'pendente',
      classMatch: 'fundo_sem_cadastro',
    });
  });

  it('erro do leitor deixa a carteira pendente, mesmo com classe casada', () => {
    const draft = draftOf({
      cnpj: FII_HIGH,
      isin: 'BR0E33CTF018',
      patliq: 1,
      valorativos: 1,
      extra: '<swap><valor>1</valor></swap>',
    });
    expect(draft).toMatchObject({ classId: 'c-sub', status: 'pendente' });
  });

  it('linha sem par fica sem instrumento e vira pendência, sem impedir a publicação', () => {
    const draft = draftOf({
      cnpj: FII_HIGH,
      isin: 'BR0E33CTF018',
      patliq: 100,
      valorativos: 100,
      quantidade: 100,
      lines: [{ cod: 'VALE3', valor: 100, op: 'C' }],
    });
    expect(draft.status).toBe('publicada');
    expect(draft.lines[0].instrumentId).toBeNull();
    expect(draft.issues).toEqual([
      {
        kind: 'linha_sem_par',
        lineOrder: 1,
        description: 'VALE3',
        identifiers: ['ticker:VALE3'],
      },
    ]);
  });

  it('dois instrumentos reivindicando a mesma linha viram conflito, não escolha', () => {
    // O ISIN é de um instrumento; o código CETIP, de outro que não tem ISIN.
    const draft = draftOf({
      cnpj: FII_HIGH,
      isin: 'BR0E33CTF018',
      patliq: 100,
      valorativos: 100,
      quantidade: 100,
      lines: [
        {
          block: 'titprivado',
          body: '<isin>BRPETRACNOR9</isin><codativo>09H00003977-</codativo><valorfindisp>100</valorfindisp>',
        },
      ],
    });
    expect(draft.issues).toMatchObject([
      { kind: 'linha_em_conflito', instrumentIds: ['i-petr', 'i-mz'] },
    ]);
    expect(draft.lines[0].instrumentId).toBeNull();
  });

  it('lote do mesmo código com outro ISIN não casa pelo código (regra dos lotes do cadastro)', () => {
    const draft = draftOf({
      cnpj: FII_HIGH,
      isin: 'BR0E33CTF018',
      patliq: 100,
      valorativos: 100,
      quantidade: 100,
      lines: [
        {
          block: 'titprivado',
          body: '<isin>BRPETRACNOR9</isin><codativo>22G0893940</codativo><valorfindisp>100</valorfindisp>',
        },
      ],
    });
    expect(draft.lines[0].instrumentId).toBe('i-petr');
    expect(draft.issues).toEqual([]);
  });
});
