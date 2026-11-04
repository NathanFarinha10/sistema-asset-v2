import { describe, expect, it } from 'vitest';

import {
  parseIssuerListState,
  toIssuerApiQuery,
  withIssuerListState,
} from '../../utils/issuerQuery';

const ID = '8dc8f5fc-aefb-4dd9-8d95-7aa7e35f0fa4';

describe('estado da lista de emissores na URL', () => {
  it('abre com todos; só "sem_nome" é pendência válida', () => {
    expect(parseIssuerListState(new URLSearchParams())).toEqual({
      search: '',
      issue: 'todos',
      openId: null,
    });
    expect(parseIssuerListState(new URLSearchParams('pendencia=outra')).issue).toBe('todos');
    expect(
      parseIssuerListState(new URLSearchParams(`pendencia=sem_nome&emissor=${ID}`))
    ).toMatchObject({ issue: 'sem_nome', openId: ID });
  });

  it('abrir e fechar o emissor mexe só no próprio parâmetro', () => {
    const opened = withIssuerListState(new URLSearchParams('busca=vortx'), { openId: ID });
    expect(opened.get('busca')).toBe('vortx');
    expect(withIssuerListState(opened, { openId: null }).get('emissor')).toBeNull();
  });

  it('a query da API leva a busca e o conhecimento', () => {
    const query = toIssuerApiQuery(
      { search: '32.402.502/0001-35', issue: 'todos', openId: null },
      { referenceDate: null, knownAt: '2026-11-04' }
    );
    expect(Object.fromEntries(query)).toEqual({
      busca: '32.402.502/0001-35',
      conhecido: '2026-11-04',
    });
  });
});
