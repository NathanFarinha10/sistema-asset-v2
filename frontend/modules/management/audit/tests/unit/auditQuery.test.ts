import { describe, expect, it } from 'vitest';

import {
  formatWhen,
  hasAuditFilters,
  pageCount,
  parseAuditState,
  toAuditApiQuery,
  toAuditFilterQuery,
  withAuditState,
} from '../../utils/auditQuery';

const params = (query: string) => new URLSearchParams(query);

describe('parseAuditState', () => {
  it('sem parâmetro, nenhum filtro e a primeira página', () => {
    const state = parseAuditState(params(''));
    expect(state).toEqual({
      search: '',
      personId: null,
      kind: null,
      outcome: null,
      area: null,
      from: null,
      to: null,
      page: 1,
    });
    expect(hasAuditFilters(state)).toBe(false);
  });

  it('lê os filtros válidos', () => {
    const id = '3f2a1b4c-5d6e-4f70-8a91-b2c3d4e5f607';
    const state = parseAuditState(
      params(
        `pessoa=${id}&tipo=acesso&resultado=recusada&area=investment/underlyings&de=2026-12-01&ate=2026-12-08&busca= ana &pagina=3`
      )
    );
    expect(state).toMatchObject({
      personId: id,
      kind: 'acesso',
      outcome: 'recusada',
      area: 'investment/underlyings',
      from: '2026-12-01',
      to: '2026-12-08',
      search: 'ana',
      page: 3,
    });
  });

  it('descarta o que não é válido', () => {
    const state = parseAuditState(
      params('pessoa=x&tipo=outro&resultado=?&area=a b&de=ontem&pagina=0')
    );
    expect(state.personId).toBeNull();
    expect(state.kind).toBeNull();
    expect(state.outcome).toBeNull();
    expect(state.area).toBeNull();
    expect(state.from).toBeNull();
    expect(state.page).toBe(1);
  });
});

describe('withAuditState', () => {
  it('mudar um filtro volta para a primeira página', () => {
    const next = withAuditState(params('tipo=acao&pagina=4'), { outcome: 'erro' });
    expect(next.get('resultado')).toBe('erro');
    expect(next.get('tipo')).toBe('acao');
    expect(next.has('pagina')).toBe(false);
  });

  it('mudar só a página mantém os filtros', () => {
    const next = withAuditState(params('tipo=acao'), { page: 2 });
    expect(next.get('pagina')).toBe('2');
    expect(next.get('tipo')).toBe('acao');
  });

  it('limpar um filtro tira o parâmetro', () => {
    const next = withAuditState(params('tipo=acao&busca=x'), { kind: null, search: '' });
    expect(next.toString()).toBe('');
  });
});

describe('consulta da API', () => {
  const state = parseAuditState(params('tipo=acao&de=2026-12-01&busca=ana&pagina=2'));

  it('o filtro vai em português e sem paginação', () => {
    expect(toAuditFilterQuery(state).toString()).toBe('busca=ana&tipo=acao&de=2026-12-01');
  });

  it('a listagem leva a página e o tamanho', () => {
    const query = toAuditApiQuery(state);
    expect(query.get('pagina')).toBe('2');
    expect(query.get('por_pagina')).toBe('50');
  });
});

describe('apresentação', () => {
  it('mostra a hora de São Paulo', () => {
    expect(formatWhen('2026-12-08T17:32:05.000Z')).toBe('08/12/2026 14:32:05');
  });

  it('devolve o texto quando a data é inválida', () => {
    expect(formatWhen('lixo')).toBe('lixo');
  });

  it('conta as páginas', () => {
    expect(pageCount(0)).toBe(1);
    expect(pageCount(50)).toBe(1);
    expect(pageCount(51)).toBe(2);
  });
});
