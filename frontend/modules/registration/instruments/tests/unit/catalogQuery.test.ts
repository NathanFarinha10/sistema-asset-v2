import { describe, expect, it } from 'vitest';

import { parseCatalogState, toApiQuery, withCatalogState } from '../../utils/catalogQuery';

const NO_CONTEXT = { referenceDate: null, knownAt: null, desk: null };
const ID = '8dc8f5fc-aefb-4dd9-8d95-7aa7e35f0fa4';

describe('estado da lista na URL', () => {
  it('abre em "todos", na página 1', () => {
    expect(parseCatalogState(new URLSearchParams())).toEqual({
      search: '',
      category: null,
      issue: 'todos',
      page: 1,
      openId: null,
      tab: 'resumo',
    });
  });

  it('a aba da ficha vai na URL; trocar de instrumento volta para o resumo', () => {
    const onTab = withCatalogState(new URLSearchParams(`instrumento=${ID}`), {
      tab: 'historico',
    });
    expect(parseCatalogState(onTab).tab).toBe('historico');
    expect(parseCatalogState(new URLSearchParams('ficha=x')).tab).toBe('resumo');
    const other = withCatalogState(onTab, { openId: null });
    expect(other.get('ficha')).toBeNull();
  });

  it('lê os valores válidos e ignora os inválidos', () => {
    const state = parseCatalogState(
      new URLSearchParams(`busca=HABT11&categoria=bond&pendencia=todos&pagina=x&instrumento=${ID}`)
    );
    expect(state).toEqual({
      search: 'HABT11',
      category: null,
      issue: 'todos',
      page: 1,
      openId: ID,
      tab: 'resumo',
    });
    expect(parseCatalogState(new URLSearchParams('instrumento=abc')).openId).toBeNull();
  });

  it('trocar o filtro volta para a página 1 e preserva o contexto da faixa', () => {
    const current = new URLSearchParams('data=2026-09-30&pagina=3&busca=x');
    const next = withCatalogState(current, { category: 'cri' });
    expect(next.get('data')).toBe('2026-09-30');
    expect(next.get('categoria')).toBe('cri');
    expect(next.get('pagina')).toBeNull();
  });

  it('o padrão não vai para a URL', () => {
    const next = withCatalogState(new URLSearchParams('pendencia=com_pendencia'), {
      issue: 'todos',
    });
    expect(next.toString()).toBe('');
  });

  it('abrir e fechar o painel não muda a página', () => {
    const opened = withCatalogState(new URLSearchParams('pagina=2'), { openId: ID });
    expect(opened.get('pagina')).toBe('2');
    expect(withCatalogState(opened, { openId: null }).get('instrumento')).toBeNull();
  });
});

describe('query da API', () => {
  it('leva os filtros e o contexto; "todos" não filtra pendência', () => {
    const state = parseCatalogState(new URLSearchParams('pendencia=todos&categoria=cri'));
    const query = toApiQuery(state, {
      referenceDate: '2026-09-30',
      knownAt: null,
      desk: 'credito',
    });
    expect(Object.fromEntries(query)).toEqual({
      categoria: 'cri',
      data: '2026-09-30',
      mesa: 'credito',
      pagina: '1',
      por_pagina: '100',
    });
    expect(
      toApiQuery(parseCatalogState(new URLSearchParams()), NO_CONTEXT).get('pendencia')
    ).toBeNull();
  });
});
