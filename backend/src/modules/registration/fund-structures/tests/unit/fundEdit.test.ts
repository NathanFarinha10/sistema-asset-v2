import { describe, expect, it } from 'vitest';

import {
  applyClassEdit,
  applyFundEdit,
  checkKindChange,
  checkNewClass,
  emptyFund,
} from '../../utils/fundEdit';
import { emptyClassSheet } from '../../utils/fundSheet';

const AT = new Date('2026-11-11T12:00:00.000Z');
const by = { author: 'u-ana', at: AT };
const load = { fonte: 'memoria_de_calculo', autor: null, em: '2026-11-04T00:00:00.000Z' };

// O XEQUE-MATE como a carga o deixou: gestora do XML, sem taxas (pendência "a confirmar").
const xeque = {
  ...emptyFund('XEQUE-MATE FIMM'),
  anbimaTypeCode: '331',
  manager: { cnpj: '08647754000140', name: 'HIGH GESTAO E INVESTIMENTOS LTDA' },
};
const sources = { name: load, manager: load, anbimaTypeCode: load };

describe('editar fundo', () => {
  it('as taxas têm uma fonte só, e gravá-las resolve a pendência "taxas a confirmar"', () => {
    const r = applyFundEdit(
      xeque,
      sources,
      { managementFee: 1.8, administrationFee: 0.2, custodyFee: 0.05 },
      [],
      by,
    );
    expect(r).toMatchObject({ ok: true, changed: ['fees'], resolved: ['taxas_a_confirmar'] });
    if (!r.ok) return;
    expect(r.fieldSources.fees).toEqual({ fonte: 'manual', autor: 'u-ana', em: AT.toISOString() });
    expect(r.fieldSources.manager).toEqual(load);
  });

  it('confirmar a gestora não muda o valor, mas a fonte passa a ser manual', () => {
    const r = applyFundEdit(xeque, sources, {}, ['manager'], by);
    expect(r).toMatchObject({
      ok: true,
      changed: ['manager'],
      resolved: ['gestora_pelo_nome', 'fundo_sem_gestora'],
    });
    if (!r.ok) return;
    expect(r.fields.manager).toEqual(xeque.manager);
    expect(r.fieldSources.manager.fonte).toBe('manual');
  });

  it('o mesmo valor não é mudança', () => {
    const r = applyFundEdit(xeque, sources, { name: xeque.name, manager: xeque.manager }, [], by);
    expect(r).toMatchObject({ ok: true, changed: [] });
  });

  it('prestador sem CNPJ é recusado (regra 16: a gestora se identifica pelo CNPJ)', () => {
    expect(
      applyFundEdit(xeque, sources, { auditor: { cnpj: null, name: 'Auditoria X' } }, [], by),
    ).toMatchObject({ ok: false, code: 'PRESTADOR_SEM_CNPJ' });
  });

  it('só fundo listado tem ticker; deixar de ser listado limpa o ticker', () => {
    expect(applyFundEdit(xeque, sources, { ticker: 'XQMT11' }, [], by)).toMatchObject({
      ok: false,
      code: 'TICKER_SEM_LISTAGEM',
    });
    const listed = { ...xeque, listed: true, ticker: 'XQMT11' };
    const r = applyFundEdit(listed, sources, { listed: false }, [], by);
    expect(r).toMatchObject({ ok: true });
    if (!r.ok) return;
    expect(r.fields.ticker).toBeNull();
    expect(r.changed).toEqual(['listed', 'ticker']);
  });

  it('a listagem tem bolsa, CETIP (balcão organizado), balcão e não listado; o `listed` acompanha', () => {
    const cetip = applyFundEdit(xeque, sources, { listingVenue: 'balcao_organizado' }, [], by);
    expect(cetip).toMatchObject({ ok: true, changed: ['listed'] });
    if (!cetip.ok) return;
    expect(cetip.fields.listingVenue).toBe('balcao_organizado');
    expect(cetip.fields.listed).toBe(true);

    const none = applyFundEdit(
      { ...xeque, listed: true, listingVenue: 'bolsa', ticker: 'XQMT11' },
      sources,
      { listingVenue: 'nao_listado' },
      [],
      by,
    );
    expect(none).toMatchObject({ ok: true });
    if (!none.ok) return;
    expect(none.fields.listed).toBe(false);
    expect(none.fields.ticker).toBeNull();

    expect(applyFundEdit(xeque, sources, { listingVenue: 'lua' }, [], by)).toMatchObject({
      ok: false,
      code: 'LISTAGEM_INVALIDA',
    });
  });

  it('o fundo listado em balcão organizado pode ter ticker', () => {
    const r = applyFundEdit(
      xeque,
      sources,
      { listingVenue: 'balcao_organizado', ticker: 'XQMT11' },
      [],
      by,
    );
    expect(r).toMatchObject({ ok: true });
  });

  it('só o `listed` antigo continua valendo e vira bolsa ou não listado', () => {
    const r = applyFundEdit(xeque, sources, { listed: true }, [], by);
    expect(r).toMatchObject({ ok: true });
    if (r.ok) expect(r.fields.listingVenue).toBe('bolsa');
  });

  it('o nome do fundo vai sempre em maiúsculas', () => {
    const r = applyFundEdit(xeque, sources, { name: '  Xeque-Mate Fimm II ' }, [], by);
    expect(r).toMatchObject({ ok: true, changed: ['name'] });
    if (r.ok) expect(r.fields.name).toBe('XEQUE-MATE FIMM II');
    // O mesmo nome, só em minúsculas, não conta como mudança.
    expect(applyFundEdit(xeque, sources, { name: 'xeque-mate fimm' }, [], by)).toMatchObject({
      ok: true,
      changed: [],
    });
  });

  it('o gestor é um usuário e conta como grupo próprio', () => {
    const r = applyFundEdit(xeque, sources, { portfolioManagerUserId: 'user-1' }, [], by);
    expect(r).toMatchObject({ ok: true, changed: ['portfolioManagerUserId'] });
    if (r.ok) expect(r.fieldSources.portfolioManagerUserId).toMatchObject({ fonte: 'manual' });
  });

  it('o prazo pede a contagem (dias úteis ou corridos)', () => {
    expect(applyFundEdit(xeque, sources, { redemptionQuotaDays: 30 }, [], by)).toMatchObject({
      ok: false,
      code: 'PRAZO_SEM_CONTAGEM',
    });
    expect(
      applyFundEdit(
        xeque,
        sources,
        { redemptionQuotaDays: 30, redemptionSettlementDays: 32, termsDayCount: 'corridos' },
        [],
        by,
      ),
    ).toMatchObject({ ok: true, changed: ['terms'] });
  });
});

describe('classes', () => {
  const sub = {
    name: 'Subordinada',
    kind: 'subordinada' as const,
    kindSource: 'decisao',
    managementFee: null,
    administrationFee: null,
    custodyFee: null,
    sheet: emptyClassSheet(),
  };

  it('a edição da classe não mexe no tipo; a taxa da classe tem fonte própria', () => {
    const r = applyClassEdit(sub, {}, { name: 'Subordinada', managementFee: 1.5 }, by);
    if ('error' in r) throw new Error(r.error.message);
    expect(r.changed).toEqual(['fees']);
    expect(r.fields).toMatchObject({ kind: 'subordinada', managementFee: 1.5 });
    expect(r.fieldSources.fees.fonte).toBe('manual');
  });

  it('a classe única não convive com outras', () => {
    expect(checkNewClass('unica', [])).toEqual({ ok: true });
    expect(checkNewClass('unica', ['senior'])).toMatchObject({ code: 'CLASSE_UNICA_COM_OUTRAS' });
    expect(checkNewClass('senior', ['unica'])).toMatchObject({ code: 'FUNDO_DE_CLASSE_UNICA' });
    // FII HIGH: Subordinada, Mezanino I e Senior V abertas; entra mais uma sênior.
    expect(checkNewClass('senior', ['subordinada', 'mezanino', 'senior'])).toEqual({ ok: true });
  });

  it('mudança de tipo: o mesmo tipo e a única com outras classes são recusados', () => {
    // A inversão do FII HIGH (pacote, Armadilha 1): a "senior" era a subordinada.
    expect(checkKindChange('senior', 'subordinada', ['mezanino'])).toEqual({ ok: true });
    expect(checkKindChange('senior', 'senior', [])).toMatchObject({ code: 'SEM_MUDANCA' });
    expect(checkKindChange('senior', 'unica', ['mezanino'])).toMatchObject({
      code: 'CLASSE_UNICA_COM_OUTRAS',
    });
  });
});
