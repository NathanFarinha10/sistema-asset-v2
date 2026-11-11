import { describe, expect, it } from 'vitest';

import { applyEdit, checkIdentifier, newInstrumentFields } from '../../utils/edit';
import { checkMerge, planIdentifierMove, repointedCount } from '../../utils/merge';

const AT = new Date('2026-11-10T12:00:00.000Z');
const by = { author: 'u-ana', at: AT };
const load = { fonte: 'sistema_anterior', autor: null, em: '2026-11-04T00:00:00.000Z' };

const quota = {
  name: 'BRL Referenciado DI',
  category: 'cota_fundo' as const,
  mold: 'cota_de_fundo' as const,
  desk: 'renda-variavel' as const,
  issuerCnpj: null,
  notes: null,
};
const sources = { name: load, category: load, mold: load, desk: load };

describe('editar instrumento', () => {
  it('só o campo alterado muda de fonte; o resto mantém quem trouxe', () => {
    const r = applyEdit(quota, sources, { issuerCnpj: '12345678000190' }, by);
    expect(r.changed).toEqual(['emissor_cnpj']);
    expect(r.fields.issuerCnpj).toBe('12345678000190');
    expect(r.fieldSources.issuerCnpj).toEqual({
      fonte: 'manual',
      autor: 'u-ana',
      em: AT.toISOString(),
    });
    expect(r.fieldSources.name).toEqual(load);
  });

  it('o molde acompanha a categoria; a mesa só muda quando a pessoa manda', () => {
    const r = applyEdit(quota, sources, { category: 'cri' }, by);
    expect(r.fields).toMatchObject({ category: 'cri', mold: 'fluxo_programado' });
    // A mesa pode ter sido trocada à mão: trocar a categoria não a devolve ao padrão.
    expect(r.fields.desk).toBe('renda-variavel');
    expect(r.changed).toEqual(['categoria', 'molde']);
  });

  it('mandar o mesmo valor não é mudança', () => {
    expect(applyEdit(quota, sources, { name: quota.name, notes: null }, by).changed).toEqual([]);
  });

  it('nulo limpa o emissor e as observações', () => {
    const withIssuer = { ...quota, issuerCnpj: '12345678000190', notes: 'a confirmar' };
    const r = applyEdit(withIssuer, sources, { issuerCnpj: null, notes: null }, by);
    expect(r.fields).toMatchObject({ issuerCnpj: null, notes: null });
    expect(r.changed).toEqual(['emissor_cnpj', 'observacoes']);
  });

  it('instrumento novo: molde e mesa partem da categoria, com fonte manual', () => {
    const r = newInstrumentFields(
      { name: 'CRI Exemplo', category: 'cri', issuerCnpj: null, notes: null },
      by,
    );
    expect(r.fields).toMatchObject({ mold: 'fluxo_programado', desk: 'credito' });
    expect(Object.keys(r.fieldSources).sort()).toEqual(['category', 'desk', 'mold', 'name']);
    expect(r.fieldSources.name.fonte).toBe('manual');
  });
});

describe('identificador digitado (regra de dado 2)', () => {
  it('ISIN de preenchimento e de banco não identificam', () => {
    for (const isin of ['BR0000000000', '000000000000', 'BRBPAC', 'abc']) {
      expect(checkIdentifier('isin', isin, 'cri')).toMatchObject({
        ok: false,
        code: 'ISIN_NAO_IDENTIFICA',
      });
    }
    expect(checkIdentifier('isin', ' brimwlcricw3 ', 'cri')).toEqual({
      ok: true,
      value: 'BRIMWLCRICW3',
      source: 'manual',
    });
  });

  it('o código SELIC do tipo não é código do título (pacote, regra 6)', () => {
    expect(checkIdentifier('cetip', '210100', 'titulo_publico')).toMatchObject({
      ok: false,
      code: 'CODIGO_DE_TIPO',
    });
    expect(checkIdentifier('cetip', '22g0893940', 'cri')).toMatchObject({
      ok: true,
      value: '22G0893940',
    });
  });

  it('tipo SELIC e vencimento só identificam título público', () => {
    expect(
      checkIdentifier('selic_vencimento', '210100|2026-09-01', 'titulo_publico'),
    ).toMatchObject({ ok: true });
    expect(checkIdentifier('selic_vencimento', '210100|2026-09-01', 'cri')).toMatchObject({
      ok: false,
      code: 'SO_TITULO_PUBLICO',
    });
    expect(
      checkIdentifier('selic_vencimento', '123456|2026-09-01', 'titulo_publico'),
    ).toMatchObject({ ok: false, code: 'SELIC_VENCIMENTO_INVALIDO' });
  });

  it('o caixa não casa por ISIN nem por código (pacote, regra 5)', () => {
    expect(checkIdentifier('isin', 'BRIMWLCRICW3', 'caixa')).toMatchObject({
      ok: false,
      code: 'CAIXA_NAO_CASA',
    });
  });

  it('o rótulo precisa da fonte que o usa', () => {
    expect(checkIdentifier('rotulo_fonte', 'HIGH FII SR', 'cota_fii')).toMatchObject({
      ok: false,
      code: 'ROTULO_SEM_FONTE',
    });
    expect(
      checkIdentifier('rotulo_fonte', 'HIGH FII SR', 'cota_fii', 'memoria_de_calculo'),
    ).toMatchObject({ ok: true, source: 'memoria_de_calculo' });
  });

  it('ticker e vazio', () => {
    expect(checkIdentifier('ticker', 'hgag11', 'cota_fii')).toMatchObject({ value: 'HGAG11' });
    expect(checkIdentifier('ticker', 'HIGH', 'acao')).toMatchObject({ code: 'TICKER_INVALIDO' });
    expect(checkIdentifier('matricula', '  ', 'imovel')).toMatchObject({
      code: 'IDENTIFICADOR_VAZIO',
    });
  });
});

describe('unir cadastros (pacote, regra 11)', () => {
  const sr = { id: 'a', name: 'HIGH FII SR', mold: 'cota_de_fundo' };
  const srv = { id: 'b', name: 'HIGH FII SRV', mold: 'cota_de_fundo' };
  const cri = { id: 'c', name: 'CRI X', mold: 'fluxo_programado' };

  it('o destino não entra na união, e os moldes têm de ser o mesmo', () => {
    expect(checkMerge([sr], srv)).toEqual({ ok: true });
    expect(checkMerge([sr], sr)).toMatchObject({ ok: false, code: 'MESMO_CADASTRO' });
    expect(checkMerge([cri], sr)).toMatchObject({ ok: false, code: 'MOLDES_DIFERENTES' });
    expect(checkMerge([], sr)).toMatchObject({ ok: false, code: 'UNIAO_VAZIA' });
    expect(checkMerge([sr, sr], srv)).toMatchObject({ ok: false, code: 'ORIGEM_REPETIDA' });
  });

  it('move o identificador que o destino não tem; o repetido só sai da origem', () => {
    const id = (rowId: string, kind: string, value: string, source = 'memoria_de_calculo') => ({
      rowId,
      kind,
      value,
      source,
    });
    const plan = planIdentifierMove(
      [id('o1', 'rotulo_fonte', 'HIGH FII SR'), id('o2', 'isin', 'BRX', 'xml_anbima')],
      [id('t1', 'isin', 'BRX', 'xml_anbima')],
    );
    expect(plan.move.map((i) => i.rowId)).toEqual(['o1']);
    expect(plan.drop.map((i) => i.rowId)).toEqual(['o2']);
  });

  it('conta o que foi reapontado', () => {
    expect(repointedCount({ repointed: { ledger_legs: ['1', '2'], trade_operations: [] } })).toBe(
      2,
    );
  });
});
