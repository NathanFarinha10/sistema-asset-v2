import { describe, expect, it } from 'vitest';

import { INSTRUMENT_CATEGORIES, MOLD_OF_CATEGORY } from '../../types/instrument.types';
import { suggestCategory, type CategoryEvidence } from '../../utils/category';

const credit = (description: string, extra: Partial<CategoryEvidence> = {}): CategoryEvidence => ({
  assetClass: 'titprivado',
  description,
  code: null,
  isin: null,
  ...extra,
});

describe('categoria sugerida (inferirCategoria, §29)', () => {
  it('a ficha de crédito vale sobre o nome', () => {
    expect(suggestCategory(credit('CRI Golden', { creditType: 'debenture' }))).toBe('debenture');
  });

  it('sigla na descrição ou no código', () => {
    expect(suggestCategory(credit('CRI 21I0183215- Golden Laghetto'))).toBe('cri');
    expect(suggestCategory(credit('CCB XPTO'))).toBe('ccb');
    expect(suggestCategory(credit('Papel sem sigla'))).toBe('credito_outro');
  });

  it('cota pela ficha, pelo nome e pelo ISIN CTF', () => {
    const quota = (description: string, extra: Partial<CategoryEvidence> = {}) =>
      suggestCategory({ assetClass: 'cotas', description, code: null, isin: null, ...extra });
    expect(quota('FIDC HIGH')).toBe('cota_fidc');
    expect(quota('FII HIGH - Senior 4')).toBe('cota_fii');
    // O XML trunca o nome: "IMOBIL" sem o I final.
    expect(quota('HIGH FUNDO DE INVEST IMOBIL MEZA')).toBe('cota_fii');
    expect(quota('BRL REFERENCIADO DI', { fundType: 'zeragem' })).toBe('cota_fundo');
  });

  it('ticker terminado em 11 na classe ação é cota', () => {
    expect(
      suggestCategory({ assetClass: 'acoes', description: 'HGAG11', code: 'HGAG11', isin: null }),
    ).toBe('cota_fundo');
    expect(
      suggestCategory({ assetClass: 'acoes', description: 'SMTO3', code: 'SMTO3', isin: null }),
    ).toBe('acao');
  });

  it('ação sem ticker de bolsa é participação societária (HIGH DES IMO, R$ 155 mi)', () => {
    const share = (code: string | null, description: string, isin: string | null = null) =>
      suggestCategory({ assetClass: 'acoes', description, code, isin });
    expect(share('HIGH DES IMO', 'HIGH DESENVOLVIMENTO IMOBILIÁRIO LTDA')).toBe('participacao');
    expect(share('PETR4', 'PETR4')).toBe('acao');
    // Como no sistema anterior: o código não termina em 11, então não é lido como cota.
    expect(share('TGAR11 (2)', 'TGAR11 (2)')).toBe('acao');
    expect(share(null, 'IFCM1', 'BRIFCMD07OR0')).toBe('acao');
  });

  it('imóvel, caixa, título público, opção e derivativo pela classe', () => {
    const byClass = (assetClass: CategoryEvidence['assetClass']) =>
      suggestCategory({ assetClass, description: 'x', code: null, isin: null });
    expect(byClass('imoveis')).toBe('imovel');
    expect(byClass('caixa')).toBe('caixa');
    expect(byClass('titpublico')).toBe('titulo_publico');
    expect(byClass('opcoes')).toBe('opcao');
    expect(byClass('swap')).toBe('derivativo');
  });
});

describe('molde', () => {
  it('toda categoria tem molde', () => {
    for (const category of INSTRUMENT_CATEGORIES) {
      expect(MOLD_OF_CATEGORY[category]).toBeTruthy();
    }
  });

  it('opção e derivativo têm o molde de derivativo; participação, o de ativo real e privado', () => {
    expect(MOLD_OF_CATEGORY.opcao).toBe('derivativo');
    expect(MOLD_OF_CATEGORY.derivativo).toBe('derivativo');
    expect(MOLD_OF_CATEGORY.participacao).toBe('ativo_real_e_privado');
  });
});
