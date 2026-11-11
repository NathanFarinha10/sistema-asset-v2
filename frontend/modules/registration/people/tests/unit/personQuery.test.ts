import { describe, expect, it } from 'vitest';

import {
  parsePersonListState,
  toPersonApiQuery,
  withPersonListState,
} from '../../utils/personQuery';

const ID = '3f2b8c1e-5a4d-4e7b-9c3a-1d2e3f4a5b6c';

describe('parsePersonListState', () => {
  it('lê filtros válidos e descarta o resto', () => {
    const state = parsePersonListState(
      new URLSearchParams(
        `busca=  Ana &papel=cotista&tipo=pj&pendencia=kyc_vencido&pagina=3&pessoa=${ID}`
      )
    );
    expect(state).toEqual({
      search: 'Ana',
      role: 'cotista',
      kind: 'pj',
      issue: 'kyc_vencido',
      page: 3,
      openId: ID,
    });
    const bad = parsePersonListState(
      new URLSearchParams('papel=rei&tipo=xx&pendencia=foo&pagina=-2&pessoa=1')
    );
    expect(bad).toEqual({
      search: '',
      role: 'todos',
      kind: 'todos',
      issue: 'todos',
      page: 1,
      openId: null,
    });
  });
});

describe('withPersonListState', () => {
  it('mudar um filtro volta para a página 1 e preserva o resto', () => {
    const next = withPersonListState(new URLSearchParams(`papel=cotista&pagina=4&pessoa=${ID}`), {
      kind: 'pf',
    });
    expect(next.get('tipo')).toBe('pf');
    expect(next.get('pagina')).toBeNull();
    expect(next.get('papel')).toBe('cotista');
    expect(next.get('pessoa')).toBe(ID);
  });

  it('abrir a pessoa mantém a página; "todos" limpa o filtro', () => {
    const next = withPersonListState(new URLSearchParams('papel=cotista&pagina=4'), {
      openId: ID,
    });
    expect(next.get('pagina')).toBe('4');
    const cleared = withPersonListState(next, { role: 'todos' });
    expect(cleared.get('papel')).toBeNull();
  });

  it('a página 1 não vai para a URL', () => {
    const back = withPersonListState(new URLSearchParams('pagina=2'), { page: 1 });
    expect(back.get('pagina')).toBeNull();
    expect(withPersonListState(new URLSearchParams(), { page: 2 }).get('pagina')).toBe('2');
  });
});

describe('toPersonApiQuery', () => {
  it('monta só os filtros ativos, com a página e o tamanho', () => {
    const query = toPersonApiQuery({
      search: 'Ana',
      role: 'devedor',
      kind: 'todos',
      issue: 'com_pendencia',
      page: 2,
      openId: ID,
    });
    expect(query.toString()).toBe(
      'pagina=2&por_pagina=50&busca=Ana&papel=devedor&pendencia=com_pendencia'
    );
  });
});
