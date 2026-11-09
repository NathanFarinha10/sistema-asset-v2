import { describe, expect, it } from 'vitest';

import { pathToRoot, resolveAssetClass, resolveDesk } from './deskResolution';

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

describe('mesa de uma posição', () => {
  const rules = new Map([
    ['credito-privado', 'mesa-credito'],
    ['ativos-reais', 'mesa-real-estate'],
  ]);

  it('a exceção da posição vence tudo: o mesmo CRI pode ser de outra mesa neste fundo', () => {
    expect(
      resolveDesk({
        positionOverride: 'mesa-real-estate',
        assetClassPath: ['credito-estruturado', 'credito-privado'],
        rules,
        legacySlug: 'credito',
      }),
    ).toMatchObject({ deskId: 'mesa-real-estate', source: 'excecao_da_posicao' });
  });

  it('sem exceção, vale a regra do nó mais específico com regra', () => {
    const specific = new Map([...rules, ['credito-estruturado', 'mesa-estruturados']]);
    expect(
      resolveDesk({
        positionOverride: null,
        assetClassPath: ['credito-estruturado', 'credito-privado'],
        rules: specific,
        legacySlug: null,
      }),
    ).toMatchObject({ deskId: 'mesa-estruturados', ruleNodeId: 'credito-estruturado' });
    expect(
      resolveDesk({
        positionOverride: null,
        assetClassPath: ['credito-estruturado', 'credito-privado'],
        rules,
        legacySlug: null,
      }),
    ).toMatchObject({
      deskId: 'mesa-credito',
      source: 'regra_da_classe',
      ruleNodeId: 'credito-privado',
    });
  });

  it('sem regra para a classe, vale o herdado; sem nada, a posição fica sem mesa', () => {
    expect(
      resolveDesk({
        positionOverride: null,
        assetClassPath: ['participacoes'],
        rules,
        legacySlug: 'real-estate',
      }),
    ).toMatchObject({ deskId: null, legacySlug: 'real-estate', source: 'herdado_do_ativo' });
    expect(
      resolveDesk({ positionOverride: null, assetClassPath: [], rules, legacySlug: null }).source,
    ).toBeNull();
  });
});
