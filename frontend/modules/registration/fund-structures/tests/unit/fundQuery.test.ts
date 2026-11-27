import { describe, expect, it } from 'vitest';

import {
  formatFee,
  FUND_RECORD_TABS,
  parseFundListState,
  toFundApiQuery,
  withFundListState,
} from '../../utils/fundQuery';

const ID = '8dc8f5fc-aefb-4dd9-8d95-7aa7e35f0fa4';

describe('estado da lista de fundos na URL', () => {
  it('abre fechada, no resumo, quando a URL não diz nada', () => {
    expect(parseFundListState(new URLSearchParams())).toEqual({
      openId: null,
      tab: 'resumo',
      fromStructuring: null,
    });
  });

  it('lê o fundo aberto; valor inválido é ignorado', () => {
    expect(parseFundListState(new URLSearchParams(`fundo=${ID}`))).toMatchObject({ openId: ID });
    expect(parseFundListState(new URLSearchParams('fundo=abc'))).toMatchObject({ openId: null });
  });

  it('não lê mais busca nem filtro de pendência', () => {
    expect(parseFundListState(new URLSearchParams('busca=high&pendencia=sem_gestora'))).toEqual({
      openId: null,
      tab: 'resumo',
      fromStructuring: null,
    });
  });

  it('o padrão não vai para a URL, e o contexto da faixa fica', () => {
    const next = withFundListState(new URLSearchParams('data=2026-09-30'), { tab: 'resumo' });
    expect(next.toString()).toBe('data=2026-09-30');
  });

  it('a aba da ficha vai na URL; trocar de fundo volta para o resumo', () => {
    const onTab = withFundListState(new URLSearchParams(`fundo=${ID}`), { tab: 'classes' });
    expect(parseFundListState(onTab).tab).toBe('classes');
    expect(parseFundListState(new URLSearchParams('ficha=x')).tab).toBe('resumo');
    expect(withFundListState(onTab, { openId: null }).get('ficha')).toBeNull();
  });

  it('a aba Documentos existe e a Fontes saiu', () => {
    const ids = FUND_RECORD_TABS.map((tab) => tab.id) as string[];
    expect(ids).toContain('documentos');
    expect(ids).not.toContain('fontes');
    expect(parseFundListState(new URLSearchParams('ficha=documentos')).tab).toBe('documentos');
    expect(parseFundListState(new URLSearchParams('ficha=fontes')).tab).toBe('resumo');
  });

  it('o Novo fundo vindo da estruturação: o id vai e volta pela URL', () => {
    const next = withFundListState(new URLSearchParams(), { fromStructuring: ID });
    expect(parseFundListState(next).fromStructuring).toBe(ID);
    expect(
      parseFundListState(new URLSearchParams('novo_da_estruturacao=x')).fromStructuring
    ).toBeNull();
    expect(withFundListState(next, { fromStructuring: null }).toString()).toBe('');
  });

  it('a query da API leva só as datas', () => {
    const query = toFundApiQuery({ referenceDate: '2026-09-30', knownAt: null });
    expect(Object.fromEntries(query)).toEqual({ data: '2026-09-30' });
    expect(toFundApiQuery({ referenceDate: null, knownAt: null }).toString()).toBe('');
  });
});

describe('taxa', () => {
  it('em % ao ano, como a ficha guarda', () => {
    expect(formatFee(1)).toBe('1,00% a.a.');
    expect(formatFee(0.05)).toBe('0,05% a.a.');
    expect(formatFee(null)).toBeNull();
  });
});
