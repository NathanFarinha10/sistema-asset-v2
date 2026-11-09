import { describe, expect, it } from 'vitest';

import { codeFrom, nodeParentProblem } from '../../utils/taxonomyRules';

describe('onde cada valor da classificação fica', () => {
  it('a subclasse fica dentro de uma classe de ativo de topo', () => {
    expect(
      nodeParentProblem('classe_de_ativo', { axis: 'classe_de_ativo', hasParent: false }),
    ).toBeNull();
    expect(nodeParentProblem('classe_de_ativo', null)).toBeNull();
  });

  it('a árvore tem só dois níveis; os outros eixos são listas', () => {
    expect(nodeParentProblem('classe_de_ativo', { axis: 'classe_de_ativo', hasParent: true })).toBe(
      'A árvore tem dois níveis: classe de ativo e subclasse.',
    );
    expect(nodeParentProblem('setor', { axis: 'setor', hasParent: false })).toBe(
      'Este eixo é uma lista: o valor não fica dentro de outro.',
    );
    expect(nodeParentProblem('classe_de_ativo', { axis: 'setor', hasParent: false })).toBe(
      'A subclasse fica dentro de uma classe de ativo.',
    );
  });

  it('o código sai do nome, sem acento; o repetido ganha número', () => {
    expect(codeFrom('Crédito estruturado', new Set())).toBe('credito-estruturado');
    expect(codeFrom('Agro', new Set(['agro']))).toBe('agro-2');
  });
});
