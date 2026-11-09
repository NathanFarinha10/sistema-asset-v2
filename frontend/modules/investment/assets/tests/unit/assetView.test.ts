import { describe, expect, it } from 'vitest';

import { assetListResponseSchema } from '../../schemas/assets.schemas';
import { isAssetTab, positionWindow } from '../../utils/assetView';

describe('ativos na tela', () => {
  it('diz de quando são as carteiras somadas', () => {
    expect(positionWindow('2026-09-24', '2026-09-24')).toBe('Carteiras de 24/09/2026');
    expect(positionWindow('2026-07-03', '2026-09-24')).toBe('Carteiras de 03/07/2026 a 24/09/2026');
  });

  it('só as abas com conteúdo existem', () => {
    expect(isAssetTab('carteira')).toBe(true);
    expect(isAssetTab('risco')).toBe(false);
  });

  it('a resposta da lista é validada na borda: quantidade pode faltar, valor não', () => {
    const row = {
      id: 'i',
      nome: 'RECD11',
      categoria: 'cota_fii',
      molde: 'cota_de_fundo',
      mesa: 'renda-variavel',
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
      mesas: ['Real estate'],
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
