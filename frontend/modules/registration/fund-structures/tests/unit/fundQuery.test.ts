import { describe, expect, it } from 'vitest';

import {
  formatFee,
  parseFundListState,
  toFundApiQuery,
  withFundListState,
} from '../../utils/fundQuery';

const ID = '8dc8f5fc-aefb-4dd9-8d95-7aa7e35f0fa4';

describe('estado da lista de fundos na URL', () => {
  it('abre com todos os fundos (são dezenas)', () => {
    expect(parseFundListState(new URLSearchParams())).toEqual({
      search: '',
      issue: 'todos',
      openId: null,
      tab: 'resumo',
      fromStructuring: null,
    });
  });

  it('lê pendência e fundo aberto válidos; ignora o resto', () => {
    expect(parseFundListState(new URLSearchParams(`pendencia=sem_gestora&fundo=${ID}`))).toEqual({
      search: '',
      issue: 'sem_gestora',
      openId: ID,
      tab: 'resumo',
      fromStructuring: null,
    });
    expect(parseFundListState(new URLSearchParams('pendencia=x&fundo=abc'))).toMatchObject({
      issue: 'todos',
      openId: null,
    });
  });

  it('o padrão não vai para a URL, e o contexto da faixa fica', () => {
    const next = withFundListState(new URLSearchParams('data=2026-09-30&pendencia=sem_gestora'), {
      issue: 'todos',
    });
    expect(next.toString()).toBe('data=2026-09-30');
  });

  it('a aba da ficha vai na URL; trocar de fundo volta para o resumo', () => {
    const onTab = withFundListState(new URLSearchParams(`fundo=${ID}`), { tab: 'classes' });
    expect(parseFundListState(onTab).tab).toBe('classes');
    expect(parseFundListState(new URLSearchParams('ficha=x')).tab).toBe('resumo');
    expect(withFundListState(onTab, { openId: null }).get('ficha')).toBeNull();
  });

  it('o Novo fundo vindo da estruturação: o id vai e volta pela URL', () => {
    const next = withFundListState(new URLSearchParams(), { fromStructuring: ID });
    expect(parseFundListState(next).fromStructuring).toBe(ID);
    expect(
      parseFundListState(new URLSearchParams('novo_da_estruturacao=x')).fromStructuring
    ).toBeNull();
    expect(withFundListState(next, { fromStructuring: null }).toString()).toBe('');
  });

  it('a query da API leva busca, pendência e as datas', () => {
    const query = toFundApiQuery(
      {
        search: 'high',
        issue: 'com_pendencia',
        openId: null,
        tab: 'resumo',
        fromStructuring: null,
      },
      { referenceDate: '2026-09-30', knownAt: null }
    );
    expect(Object.fromEntries(query)).toEqual({
      busca: 'high',
      pendencia: 'com_pendencia',
      data: '2026-09-30',
    });
  });
});

describe('taxa', () => {
  it('em % ao ano, como a ficha guarda', () => {
    expect(formatFee(1)).toBe('1,00% a.a.');
    expect(formatFee(0.05)).toBe('0,05% a.a.');
    expect(formatFee(null)).toBeNull();
  });
});
