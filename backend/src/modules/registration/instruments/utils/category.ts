import type { AnbimaAssetClass, InstrumentCategory } from '../types/instrument.types';

import { isFundQuotaIsin, isTicker } from '@shared/domain/identity';

/** O que a ficha de crédito do sistema anterior chamava de tipo. */
const CATEGORY_OF_CREDIT_TYPE: Record<string, InstrumentCategory> = {
  cri: 'cri',
  cci: 'cci',
  debenture: 'debenture',
  nota_comercial: 'nota_comercial',
  fidc: 'cota_fidc',
  outro: 'credito_outro',
};

/** O que a ficha de fundo investido chamava de tipo. */
const CATEGORY_OF_FUND_TYPE: Record<string, InstrumentCategory> = {
  fidc: 'cota_fidc',
  fii: 'cota_fii',
};

export interface CategoryEvidence {
  assetClass: AnbimaAssetClass;
  description: string;
  code: string | null;
  isin: string | null;
  /** Tipo da ficha de crédito, quando alguém já classificou o papel. */
  creditType?: string | null;
  /** Tipo da ficha de fundo investido. */
  fundType?: string | null;
}

/**
 * Categoria **sugerida** para um papel novo (`inferirCategoria`, §29). É o ponto de partida
 * do fluxo "Novo instrumento" e da carga inicial; quem confirma é o cadastro.
 *
 * A ordem importa: caixa, imóvel, título público, derivativo, opção; depois crédito pela
 * ficha e pela sigla; cota pela ficha e pelo nome; ação com ticker; o resto da subclasse
 * "ação" é participação societária.
 */
export function suggestCategory(evidence: CategoryEvidence): InstrumentCategory {
  const { assetClass } = evidence;
  if (assetClass === 'caixa') return 'caixa';
  if (assetClass === 'imoveis') return 'imovel';
  if (assetClass === 'titpublico') return 'titulo_publico';
  if (assetClass === 'swap' || assetClass === 'termo' || assetClass === 'futuro') {
    return 'derivativo';
  }
  if (assetClass === 'opcoes') return 'opcao';

  const text = ` ${evidence.description} ${evidence.code ?? ''} `.toUpperCase();

  if (assetClass === 'titprivado') {
    const fromSheet = evidence.creditType
      ? CATEGORY_OF_CREDIT_TYPE[evidence.creditType]
      : undefined;
    if (fromSheet) return fromSheet;
    if (/\bCRI\b/.test(text)) return 'cri';
    if (/\bCRA\b/.test(text)) return 'cra';
    if (/\bCCB\b/.test(text)) return 'ccb';
    if (/\bCCI\b/.test(text)) return 'cci';
    if (/\bDEB|DEBENTURE|DEBÊNTURE/.test(text)) return 'debenture';
    if (/\bNC\b|NOTA COMERCIAL/.test(text)) return 'nota_comercial';
    if (/\b(CDB|LF|LCI|LCA|LIG|DPGE)\b/.test(text)) return 'titulo_bancario';
    return 'credito_outro';
  }

  const isQuota =
    assetClass === 'cotas' ||
    (evidence.isin !== null && isFundQuotaIsin(evidence.isin)) ||
    /11$/.test(evidence.code ?? '');
  if (isQuota) {
    const fromSheet = evidence.fundType ? CATEGORY_OF_FUND_TYPE[evidence.fundType] : undefined;
    if (fromSheet) return fromSheet;
    if (evidence.fundType) return 'cota_fundo';
    if (/\bFIDC\b/.test(text)) return 'cota_fidc';
    // "IMOBIL" sem o I final: o XML trunca ("HIGH FUNDO DE INVEST IMOBIL MEZA").
    if (/\bFII\b|IMOBIL/.test(text)) return 'cota_fii';
    return 'cota_fundo';
  }

  if (assetClass !== 'acoes') return 'credito_outro';

  // Ação de bolsa tem ticker; o resto que o arquivo chama de ação é participação fora de
  // bolsa ("HIGH DES IMO", R$ 155 mi).
  const startsWithTicker = (value: string | null): boolean =>
    value !== null && isTicker(value.trim().toUpperCase().split(/\s+/)[0]);
  return startsWithTicker(evidence.code) || startsWithTicker(evidence.description)
    ? 'acao'
    : 'participacao';
}
