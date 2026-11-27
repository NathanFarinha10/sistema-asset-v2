import { describe, expect, it } from 'vitest';

import {
  parseManagerListState,
  toManagerApiQuery,
  withManagerListState,
} from '../../utils/managerQuery';

const ID = '8a8c68e4-6ad4-4d06-aedc-75ccbea0515f';

describe('estado da lista de gestoras na URL', () => {
  it('abre inteira, no resumo, quando a URL não diz nada', () => {
    expect(parseManagerListState(new URLSearchParams(''))).toEqual({
      search: '',
      status: 'todas',
      issue: 'todos',
      openId: null,
      tab: 'resumo',
    });
  });

  it('lê busca, situação, pendência, painel aberto e aba', () => {
    const state = parseManagerListState(
      new URLSearchParams(
        `busca= high &situacao=ativa&pendencia=sem_codigo_cvm&gestora=${ID}&ficha=documentos`
      )
    );
    expect(state).toEqual({
      search: 'high',
      status: 'ativa',
      issue: 'sem_codigo_cvm',
      openId: ID,
      tab: 'documentos',
    });
  });

  it('ignora valor inválido em vez de quebrar', () => {
    const state = parseManagerListState(
      new URLSearchParams('situacao=xx&pendencia=yy&gestora=nao-e-uuid&ficha=zz')
    );
    expect(state).toMatchObject({ status: 'todas', issue: 'todos', openId: null, tab: 'resumo' });
  });

  it('trocar de gestora volta para o resumo; a aba resumo sai da URL', () => {
    const current = new URLSearchParams(`gestora=${ID}&ficha=documentos`);
    const other = withManagerListState(current, { openId: '1c1c68e4-6ad4-4d06-aedc-75ccbea0515f' });
    expect(other.get('ficha')).toBeNull();
    const back = withManagerListState(current, { tab: 'resumo' });
    expect(back.get('ficha')).toBeNull();
    expect(back.get('gestora')).toBe(ID);
  });

  it('só manda para a API o que filtra', () => {
    const state = parseManagerListState(
      new URLSearchParams(`busca=high&situacao=suspensa&gestora=${ID}&ficha=fundos`)
    );
    expect(toManagerApiQuery(state).toString()).toBe('busca=high&situacao=suspensa');
    expect(toManagerApiQuery(parseManagerListState(new URLSearchParams(''))).toString()).toBe('');
  });
});
