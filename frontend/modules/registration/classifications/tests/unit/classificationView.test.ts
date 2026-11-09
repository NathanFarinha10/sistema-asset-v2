import { describe, expect, it } from 'vitest';

import type { TaxonomyNode } from '../../schemas/classification.schemas';
import {
  assetClassOptions,
  assetClassTree,
  isSection,
  nodeLabel,
} from '../../utils/classificationView';

const node = (
  id: string,
  nome: string,
  mae_id: string | null,
  ordem: number,
  eixo = 'classe_de_ativo'
): TaxonomyNode => ({
  id,
  codigo: id,
  eixo,
  nome,
  mae_id,
  descricao: null,
  ordem,
  ativos: 0,
});

const nodes = [
  node('cp', 'Crédito privado', null, 20),
  node('rf', 'Renda fixa', null, 10),
  node('ce', 'Crédito estruturado', 'cp', 10),
  node('cc', 'Crédito corporativo', 'cp', 20),
  node('pe', 'Private equity', null, 30),
  node('cdi', 'CDI', null, 10, 'indexador'),
];

describe('classes de ativo na tela', () => {
  it('monta classe › subclasses na ordem cadastrada, só do eixo de classe de ativo', () => {
    const tree = assetClassTree(nodes);
    expect(tree.map((t) => t.node.nome)).toEqual([
      'Renda fixa',
      'Crédito privado',
      'Private equity',
    ]);
    expect(tree[1].children.map((c) => c.nome)).toEqual([
      'Crédito estruturado',
      'Crédito corporativo',
    ]);
  });

  it('o nome completo da subclasse leva a classe de ativo', () => {
    expect(nodeLabel(nodes, 'ce')).toBe('Crédito privado › Crédito estruturado');
    expect(nodeLabel(nodes, 'rf')).toBe('Renda fixa');
    expect(nodeLabel(nodes, null)).toBe('—');
  });

  it('para escolher: as subclasses, e a classe de topo só quando não tem subclasse', () => {
    expect(assetClassOptions(nodes).map((o) => o.label)).toEqual([
      'Renda fixa',
      'Crédito privado › Crédito estruturado',
      'Crédito privado › Crédito corporativo',
      'Private equity',
    ]);
  });

  it('a aba vem da URL e o valor desconhecido é ignorado', () => {
    expect(isSection('ativos')).toBe(true);
    expect(isSection('qualquer')).toBe(false);
  });
});
