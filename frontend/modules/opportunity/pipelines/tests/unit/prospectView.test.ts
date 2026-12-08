import { describe, expect, it } from 'vitest';

import {
  parseProspectState,
  prospectPendingCriteria,
  withProspectState,
} from '../../utils/prospectView';

const ID = '1b978f1d-8c83-4542-8121-4d06f82492e6';

describe('Novos Ativos na URL', () => {
  it('só o ativo aberto conta; um ?esteira= de link antigo é ignorado', () => {
    expect(parseProspectState(new URLSearchParams())).toEqual({ prospectId: null });
    expect(parseProspectState(new URLSearchParams('esteira=fundos'))).toEqual({
      prospectId: null,
    });
    expect(parseProspectState(new URLSearchParams(`esteira=fundos&ativo=${ID}`))).toEqual({
      prospectId: ID,
    });
    expect(parseProspectState(new URLSearchParams('ativo=nao-e-id')).prospectId).toBeNull();
  });

  it('abrir e fechar o ativo mexe só no ?ativo=, e o link antigo perde o ?esteira=', () => {
    const opened = withProspectState(new URLSearchParams('esteira=fundos'), { prospectId: ID });
    expect(opened.toString()).toBe(`ativo=${ID}`);
    expect(withProspectState(opened, { prospectId: null }).toString()).toBe('');
  });
});

describe('critérios ao mover', () => {
  const criteria = [
    {
      etapa: 'recomendado',
      itens: [{ id: 'parecer', nome: 'Parecer de análise anexado', cumprido: true }],
    },
  ];

  it('ao recomendar, a recomendação conta pelo que foi digitado', () => {
    expect(prospectPendingCriteria(criteria, 'recomendado', 'recomendado', '')).toEqual([
      { id: 'parecer', nome: 'Parecer de análise anexado', cumprido: true },
      { id: 'recomendacao', nome: 'Recomendação escrita', cumprido: false },
    ]);
    expect(
      prospectPendingCriteria(criteria, 'recomendado', 'recomendado', 'Comprar').every(
        (c) => c.cumprido
      )
    ).toBe(true);
  });

  it('outra etapa não pede a recomendação', () => {
    expect(prospectPendingCriteria(criteria, 'termos', 'recomendado', '')).toEqual([]);
  });
});
