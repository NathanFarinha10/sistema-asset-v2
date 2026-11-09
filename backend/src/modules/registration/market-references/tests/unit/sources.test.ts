import { describe, expect, it } from 'vitest';

import { newQuotes, parseEttj, parseFocus, parseSgs } from '../../utils/sources';

// Amostras reais coletadas em 09/11/2026 (SGS 12, Focus e ETTJ de 06/11/2026), encurtadas.

describe('SGS do BCB', () => {
  it('lê data dd/mm/aaaa e valor em texto', () => {
    expect(parseSgs([{ data: '06/11/2026', valor: '0.050788' }])).toEqual([
      { date: '2026-11-06', value: 0.050788 },
    ]);
  });

  it('leiaute desconhecido é erro, não tentativa', () => {
    expect(() => parseSgs({ erro: 'x' })).toThrow(/lista/);
    expect(() => parseSgs([{ data: '2026-11-06', valor: '1' }])).toThrow(/dd\/mm\/aaaa/);
    expect(() => parseSgs([{ data: '06/11/2026', valor: 'abc' }])).toThrow(/inválido/);
  });
});

describe('Focus', () => {
  it('lê indicador, ano, data da pesquisa, mediana e dispersão', () => {
    const rows = parseFocus({
      value: [
        {
          Indicador: 'IPCA',
          Data: '2026-11-06',
          DataReferencia: '2026',
          Media: 5.2131,
          Mediana: 5.2195,
          DesvioPadrao: 0.1445,
          Minimo: 4.9102,
          Maximo: 5.6,
          numeroRespondentes: 82,
          baseCalculo: 0,
        },
      ],
    });
    expect(rows[0]).toEqual({
      indicator: 'IPCA',
      referenceYear: 2026,
      surveyDate: '2026-11-06',
      median: 5.2195,
      mean: 5.2131,
      stdDev: 0.1445,
      minimum: 4.9102,
      maximum: 5.6,
      respondents: 82,
    });
  });

  it('sem `value` ou sem mediana é erro', () => {
    expect(() => parseFocus({})).toThrow(/value/);
    expect(() => parseFocus({ value: [{ Indicador: 'IPCA', Data: '2026-11-06' }] })).toThrow();
  });
});

const ETTJ = `06/11/2026;Beta 1;Beta 2;Beta 3;Beta 4;Lambda 1;Lambda 2
PREFIXADOS;0,142574760785414;-7,5884442277111E-03;-7,48944729343998E-03;3,89582031522538E-02;1,45258310022224;0,353008109443856
IPCA;7,17236579482697E-02;-6,01802381694713E-02;7,33736135708851E-02;1,54871817812221E-02;1,4568116028318;0,29765236105938

ETTJ Inflação Implicita (IPCA)
Vertices;ETTJ IPCA;ETTJ PREF;Inflação Implícita
252;6,3470;14,1829;7,3682
1.008;7,8109;15,1385;6,7967
2.646;7,6643;;

PREFIXADOS (CIRCULAR 3.361)
Vertices;Taxa (%a.a.)
21;13,5571
`;

describe('ETTJ da ANBIMA', () => {
  it('lê a data, os parâmetros Svensson e os vértices; vértice só de IPCA fica sem pré', () => {
    const c = parseEttj(ETTJ);
    expect(c.date).toBe('2026-11-06');
    expect(c.parameters.PREFIXADOS[0]).toBeCloseTo(0.142574760785414, 12);
    expect(c.parameters.IPCA[5]).toBeCloseTo(0.29765236105938, 12);
    expect(c.points).toEqual([
      { businessDays: 252, real: 6.347, prefixed: 14.1829, implied: 7.3682 },
      { businessDays: 1008, real: 7.8109, prefixed: 15.1385, implied: 6.7967 },
      { businessDays: 2646, real: 7.6643, prefixed: null, implied: null },
    ]);
  });

  it('a data sem curva (a ANBIMA guarda poucos dias) é erro', () => {
    expect(() => parseEttj('')).toThrow(/cabeçalho/);
  });

  it('a coluna é achada pelo nome, não pela posição', () => {
    const swapped = ETTJ.replace(
      'Vertices;ETTJ IPCA;ETTJ PREF;Inflação Implícita\n252;6,3470;14,1829;7,3682',
      'Vertices;ETTJ PREF;ETTJ IPCA;Inflação Implícita\n252;14,1829;6,3470;7,3682',
    );
    expect(parseEttj(swapped).points[0]).toMatchObject({ real: 6.347, prefixed: 14.1829 });
  });
});

describe('o que entra de uma coleta', () => {
  it('ponto novo entra; igual é ignorado; diferente é revisão e não sobrescreve', () => {
    const existing = new Map([
      ['2026-11-05', 0.050788],
      ['2026-11-06', 0.050788],
    ]);
    const r = newQuotes(existing, [
      { date: '2026-11-05', value: 0.050788 },
      { date: '2026-11-06', value: 0.0508 },
      { date: '2026-11-07', value: 0.050788 },
    ]);
    expect(r.toInsert).toEqual([{ date: '2026-11-07', value: 0.050788 }]);
    expect(r.revisions).toEqual([{ date: '2026-11-06', stored: 0.050788, source: 0.0508 }]);
    expect(r.unchanged).toBe(1);
  });
});
