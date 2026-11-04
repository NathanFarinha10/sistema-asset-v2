import { describe, expect, it } from 'vitest';

import {
  countByKind,
  parseQueueState,
  toItemsApiQuery,
  withQueueState,
} from '../../utils/queueQuery';

const ID = '2c0ad88a-4709-4b78-a57f-e43fdb317eba';

describe('estado das telas da fila na URL', () => {
  it('lê área, visão, tipo e item; a visão padrão depende da tela', () => {
    expect(
      parseQueueState(
        new URLSearchParams(`area=backoffice&visao=comigo&tipo=linha_sem_par&item=${ID}`)
      )
    ).toEqual({ area: 'backoffice', view: 'comigo', kind: 'linha_sem_par', itemId: ID });
    expect(parseQueueState(new URLSearchParams(''), 'na_fila').view).toBe('na_fila');
  });

  it('valor inválido é ignorado, nunca erro na tela', () => {
    expect(parseQueueState(new URLSearchParams('area=<x>&visao=todas&tipo=1&item=abc'))).toEqual({
      area: null,
      view: 'abertos',
      kind: null,
      itemId: null,
    });
  });

  it('mudar o estado preserva o resto da URL', () => {
    expect(
      withQueueState(new URLSearchParams(`data=2026-09-30&item=${ID}`), {
        area: 'gestao',
        itemId: null,
      }).toString()
    ).toBe('data=2026-09-30&area=gestao');
  });

  it('a API recebe a visão, a área, o tipo e, na tela de pendências, só pendências', () => {
    expect(
      toItemsApiQuery(
        { area: 'backoffice', view: 'na_fila', kind: null, itemId: ID },
        true
      ).toString()
    ).toBe('visao=na_fila&area=backoffice&pendencias=true');
  });

  it('conta os tipos da lista, do mais comum ao mais raro', () => {
    expect(
      countByKind([
        { tipo: 'b', titulo: 'B' },
        { tipo: 'a', titulo: 'A' },
        { tipo: 'b', titulo: 'B' },
      ])
    ).toEqual([
      { kind: 'b', label: 'B', count: 2 },
      { kind: 'a', label: 'A', count: 1 },
    ]);
  });
});
