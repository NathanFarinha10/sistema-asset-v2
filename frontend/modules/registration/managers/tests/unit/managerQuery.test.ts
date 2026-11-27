import { describe, expect, it } from 'vitest';

import { parseManagerListState, withManagerListState } from '../../utils/managerQuery';

const ID = '8a8c68e4-6ad4-4d06-aedc-75ccbea0515f';

describe('estado da lista de gestoras na URL', () => {
  it('abre fechada, no resumo, quando a URL não diz nada', () => {
    expect(parseManagerListState(new URLSearchParams(''))).toEqual({
      openId: null,
      tab: 'resumo',
    });
  });

  it('lê o painel aberto e a aba', () => {
    expect(parseManagerListState(new URLSearchParams(`gestora=${ID}&ficha=documentos`))).toEqual({
      openId: ID,
      tab: 'documentos',
    });
  });

  it('ignora valor inválido em vez de quebrar', () => {
    expect(parseManagerListState(new URLSearchParams('gestora=nao-e-uuid&ficha=zz'))).toEqual({
      openId: null,
      tab: 'resumo',
    });
  });

  it('não lê mais busca nem filtro: são sempre poucas gestoras', () => {
    const state = parseManagerListState(new URLSearchParams('busca=high&situacao=ativa'));
    expect(state).toEqual({ openId: null, tab: 'resumo' });
  });

  it('trocar de gestora volta para o resumo; a aba resumo sai da URL', () => {
    const current = new URLSearchParams(`gestora=${ID}&ficha=documentos`);
    const other = withManagerListState(current, { openId: '1c1c68e4-6ad4-4d06-aedc-75ccbea0515f' });
    expect(other.get('ficha')).toBeNull();
    const back = withManagerListState(current, { tab: 'resumo' });
    expect(back.get('ficha')).toBeNull();
    expect(back.get('gestora')).toBe(ID);
  });
});
