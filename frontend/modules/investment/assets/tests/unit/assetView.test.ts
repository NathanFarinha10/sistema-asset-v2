import { describe, expect, it } from 'vitest';

import { assetListResponseSchema } from '../../schemas/assets.schemas';
import {
  ASSET_TAB_LABELS,
  assetSubTabs,
  defaultAssetSubTab,
  isAssetSubTab,
  isAssetTab,
  newestFirst,
  totalChange,
} from '../../utils/assetView';

describe('ativos na tela', () => {
  it('a série abre no mês mais recente e a variação total vai do primeiro ao último ponto', () => {
    const point = (data: string, valor: number) => ({
      data,
      valor,
      quantidade: null,
      pu_medio: null,
      fundos: 1,
      variacao: null,
    });
    const series = [point('2026-01-31', 1000), point('2026-02-28', 1500)];
    expect(newestFirst(series).map((p) => p.data)).toEqual(['2026-02-28', '2026-01-31']);
    expect(series[0].data).toBe('2026-01-31');
    expect(totalChange(series)).toEqual({ value: 500, pct: 0.5 });
    expect(totalChange([series[0]])).toBeNull();
    expect(totalChange([point('a', 0), point('b', 10)])).toEqual({ value: 10, pct: null });
  });

  it('só as abas com conteúdo existem', () => {
    expect(isAssetTab('carteira')).toBe(true);
    expect(isAssetTab('governanca')).toBe(true);
    // A Governança leva o nome do modelo de abas; só a Carteira vira "Posições".
    expect(ASSET_TAB_LABELS.governanca).toBeUndefined();
    expect(ASSET_TAB_LABELS.carteira).toBe('Posições');
    expect(isAssetTab('risco')).toBe(false);
  });

  it('a Governança do ativo tem a Agenda e o Histórico, e abre na Agenda', () => {
    expect(assetSubTabs('governanca')).toEqual(['agenda', 'historico']);
    expect(defaultAssetSubTab('governanca')).toBe('agenda');
    expect(isAssetSubTab('governanca', 'historico')).toBe(true);
    expect(isAssetSubTab('governanca', 'documentos')).toBe(false);
    expect(isAssetSubTab('panorama', 'agenda')).toBe(false);
    expect(defaultAssetSubTab('panorama')).toBeUndefined();
  });

  it('a resposta da lista é validada na borda: quantidade pode faltar, valor não', () => {
    const row = {
      id: 'i',
      nome: 'RECD11',
      categoria: 'cota_fii',
      molde: 'cota_de_fundo',
      emissor_cnpj: null,
      valor: 991420.4,
      quantidade: null,
      fundos: 1,
      classes: 1,
      carteira_mais_antiga: '2026-09-24',
      carteira_mais_nova: '2026-09-24',
      tem_intra_fundo: false,
      classe_de_ativo: 'Ativos reais',
      subclasse: 'Fundos imobiliários',
      origem_da_classe: 'padrao_da_categoria',
    };
    const body = {
      data: '2026-11-05',
      ativos: [row],
      sem_cadastro: { linhas: 0, valor: 0, carteiras: 0 },
    };
    expect(assetListResponseSchema.safeParse(body).success).toBe(true);
    expect(
      assetListResponseSchema.safeParse({ ...body, ativos: [{ ...row, valor: null }] }).success
    ).toBe(false);
  });
});
