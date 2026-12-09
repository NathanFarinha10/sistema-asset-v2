import { describe, expect, it } from 'vitest';

import {
  describeAssetClass,
  pathToRoot,
  resolveAssetClass,
  type AssetClassInputs,
} from './assetClassResolution';

// Crédito privado › Crédito estruturado; Ativos reais › Fundos imobiliários.
const parentOf = new Map<string, string | null>([
  ['credito-privado', null],
  ['credito-estruturado', 'credito-privado'],
  ['ativos-reais', null],
  ['fundos-imobiliarios', 'ativos-reais'],
]);

describe('classe de ativo de um ativo', () => {
  it('a exceção do ativo vence o padrão da categoria', () => {
    expect(
      resolveAssetClass({
        instrumentException: 'fundos-imobiliarios',
        categoryDefault: 'credito-estruturado',
      }),
    ).toEqual({ nodeId: 'fundos-imobiliarios', source: 'excecao_do_ativo' });
    expect(
      resolveAssetClass({ instrumentException: null, categoryDefault: 'credito-estruturado' }),
    ).toEqual({
      nodeId: 'credito-estruturado',
      source: 'padrao_da_categoria',
    });
  });

  it('sem exceção e sem padrão, o ativo fica sem classe (não inventa)', () => {
    expect(resolveAssetClass({ instrumentException: null, categoryDefault: null })).toEqual({
      nodeId: null,
      source: null,
    });
  });

  it('o caminho vai da subclasse ao topo e para em ciclo', () => {
    expect(pathToRoot('credito-estruturado', parentOf)).toEqual([
      'credito-estruturado',
      'credito-privado',
    ]);
    const loop = new Map<string, string | null>([
      ['a', 'b'],
      ['b', 'a'],
    ]);
    expect(pathToRoot('a', loop)).toEqual(['a', 'b']);
  });
});

describe('descrição da classe de ativo', () => {
  const inputs: AssetClassInputs = {
    categoryDefault: new Map([['cri', 'credito-estruturado']]),
    assetClassException: new Map([['ativo-fii', 'fundos-imobiliarios']]),
    parentOf,
    nodeName: new Map([
      ['credito-privado', 'Crédito privado'],
      ['credito-estruturado', 'Crédito estruturado'],
      ['ativos-reais', 'Ativos reais'],
      ['fundos-imobiliarios', 'Fundos imobiliários'],
    ]),
  };

  it('o padrão da categoria dá a classe de topo e a subclasse', () => {
    expect(describeAssetClass(inputs, { id: 'ativo-cri', category: 'cri' })).toEqual({
      top: { id: 'credito-privado', name: 'Crédito privado' },
      subclass: { id: 'credito-estruturado', name: 'Crédito estruturado' },
      source: 'padrao_da_categoria',
    });
  });

  it('a exceção do ativo vence o padrão da categoria', () => {
    expect(describeAssetClass(inputs, { id: 'ativo-fii', category: 'cri' })).toEqual({
      top: { id: 'ativos-reais', name: 'Ativos reais' },
      subclass: { id: 'fundos-imobiliarios', name: 'Fundos imobiliários' },
      source: 'excecao_do_ativo',
    });
  });

  it('o ativo sem exceção e sem padrão fica sem classe', () => {
    expect(describeAssetClass(inputs, { id: 'x', category: 'caixa' })).toEqual({
      top: null,
      subclass: null,
      source: null,
    });
  });

  it('a classe de topo não tem subclasse', () => {
    const top: AssetClassInputs = {
      ...inputs,
      categoryDefault: new Map([['acao', 'ativos-reais']]),
    };
    expect(describeAssetClass(top, { id: 'y', category: 'acao' })).toMatchObject({
      top: { id: 'ativos-reais' },
      subclass: null,
    });
  });
});
