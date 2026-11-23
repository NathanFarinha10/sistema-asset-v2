import { describe, expect, it } from 'vitest';

import type { ClassSheetView, FundSheetView } from '@/shared/config/fundSheet';
import { accountLabel, performanceLabel } from '@/shared/config/fundSheet';

import {
  toAccountForm,
  toAccountPayload,
  toClassSheetForm,
  toClassSheetPayload,
  toFundSheetForm,
  toFundSheetPayload,
} from '../../utils/sheetForm';

const emptyFund: FundSheetView = {
  taxa_performance: null,
  taxa_maxima_administracao: null,
  taxa_saida: null,
  classe_anbima: null,
  publico_alvo: null,
  tributacao: null,
  agencia_rating: null,
  minimos: { aplicacao_inicial: null, movimentacao: null, saldo: null },
  inicio: null,
  observacoes: null,
};

const emptyClass: ClassSheetView = {
  taxa_performance: null,
  taxa_maxima_administracao: null,
  taxa_saida: null,
  publico_alvo: null,
  tributacao: null,
  prazos: {
    aplicacao_cotizacao: null,
    aplicacao_liquidacao: null,
    resgate_cotizacao: null,
    resgate_liquidacao: null,
    contagem: null,
  },
  observacoes: null,
};

describe('ficha do fundo', () => {
  it('sem mudança, o corpo vem vazio', () => {
    expect(toFundSheetPayload(toFundSheetForm(emptyFund), emptyFund)).toEqual({
      ok: true,
      value: {},
    });
  });

  it('a performance vai inteira, e só o que mudou vai junto', () => {
    const form = toFundSheetForm(emptyFund);
    form.performance = {
      taxa: '20',
      forma: 'percentual',
      indice: 'cdi',
      valor: '100',
      periodicidade: 'semestral',
      metodo: 'passivo',
      linha_dagua: 'sim',
    };
    form.publico_alvo = 'qualificado';
    form.movimentacao = '1.000,50';
    const r = toFundSheetPayload(form, emptyFund);
    expect(r).toEqual({
      ok: true,
      value: {
        taxa_performance: {
          taxa: 20,
          regua: { forma: 'percentual', indice: 'CDI', valor: 100 },
          periodicidade: 'semestral',
          metodo: 'passivo',
          linha_dagua: true,
        },
        publico_alvo: 'qualificado',
        minimos: { movimentacao: 1000.5 },
      },
    });
  });

  it('régua sem taxa é recusada; número inválido diz o campo', () => {
    const form = toFundSheetForm(emptyFund);
    form.performance.indice = 'CDI';
    expect(toFundSheetPayload(form, emptyFund)).toMatchObject({ ok: false });
    const bad = toFundSheetForm(emptyFund);
    bad.taxa_saida = 'abc';
    expect(toFundSheetPayload(bad, emptyFund)).toEqual({
      ok: false,
      error: 'Taxa de saída: informe um número.',
    });
  });
});

describe('ficha da classe', () => {
  it('prazos e público-alvo da classe; o resto continua do fundo', () => {
    const form = toClassSheetForm(emptyClass);
    form.resgate_cotizacao = '30';
    form.contagem = 'corridos';
    form.publico_alvo = 'profissional';
    expect(toClassSheetPayload(form, emptyClass)).toEqual({
      ok: true,
      value: {
        publico_alvo: 'profissional',
        prazos: { resgate_cotizacao: 30, contagem: 'corridos' },
      },
    });
  });
});

describe('conta', () => {
  it('a nova vai inteira; a edição só leva o que mudou', () => {
    const form = { ...toAccountForm(), rotulo: 'CETIP', tipo: 'liquidacao', conta: '12345' };
    const created = toAccountPayload(form);
    expect(created).toMatchObject({
      ok: true,
      value: { rotulo: 'CETIP', tipo: 'liquidacao', moeda: 'BRL' },
    });
    const view = {
      id: 'a',
      classe_id: null,
      rotulo: 'CETIP',
      tipo: 'liquidacao',
      banco_codigo: null,
      banco_nome: null,
      agencia: null,
      conta: '12345',
      digito: null,
      tipo_de_conta: null,
      moeda: 'BRL',
      identificador: null,
      principal: false,
      observacoes: null,
      vigente_desde: '2026-11-17',
    };
    expect(toAccountPayload({ ...toAccountForm(view), principal: true }, view)).toEqual({
      ok: true,
      value: { principal: true },
    });
    expect(toAccountPayload({ ...form, banco_codigo: '34' })).toMatchObject({ ok: false });
    expect(accountLabel(view)).toBe('conta 12345');
  });
});

describe('leitura da performance', () => {
  it('numa frase', () => {
    expect(
      performanceLabel({
        taxa: 20,
        regua: { forma: 'percentual', indice: 'CDI', valor: 100 },
        periodicidade: 'semestral',
        metodo: 'passivo',
        linha_dagua: true,
      })
    ).toBe("20,00% do que exceder 100% do CDI, semestral, método do passivo, com linha d'água");
    expect(performanceLabel(null)).toBeNull();
  });
});
