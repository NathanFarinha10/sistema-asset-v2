import { describe, expect, it } from 'vitest';

import {
  parseProspectState,
  prospectPendingCriteria,
  withProspectState,
} from '../../utils/prospectView';

const ID = '1b978f1d-8c83-4542-8121-4d06f82492e6';

describe('Novos Ativos na URL', () => {
  it('abre no crédito estruturado; esteira inválida volta para ele', () => {
    expect(parseProspectState(new URLSearchParams())).toEqual({
      track: 'credito',
      prospectId: null,
    });
    expect(parseProspectState(new URLSearchParams('esteira=imoveis')).track).toBe('credito');
    expect(parseProspectState(new URLSearchParams(`esteira=fundos&ativo=${ID}`))).toEqual({
      track: 'fundos',
      prospectId: ID,
    });
  });

  it('trocar de esteira fecha o ativo; o padrão não vai para a URL', () => {
    const opened = withProspectState(new URLSearchParams('esteira=fundos'), { prospectId: ID });
    expect(withProspectState(opened, { track: 'credito' }).toString()).toBe('');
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
