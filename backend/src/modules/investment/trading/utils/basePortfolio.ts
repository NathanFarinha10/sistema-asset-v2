import type { Segment } from '../types/trading.types';

import type { PretradePosition } from './pretrade';

/**
 * Da carteira do administrador (linhas do XML ANBIMA ou da memória de cálculo) à carteira do
 * pré-trade. Puro. As tabelas abaixo são declaradas, não deduzidas: o bloco do XML diz o
 * segmento, e a categoria do cadastro diz o segmento de um ativo operado.
 */

/** O segmento de cada bloco do leiaute ANBIMA. */
export const BLOCK_SEGMENTS: Record<string, Segment> = {
  titprivado: 'credito_privado',
  titpublico: 'titulos_publicos',
  cotas: 'fundos',
  acoes: 'renda_variavel',
  opcoesacoes: 'renda_variavel',
  imoveis: 'imoveis',
  caixa: 'caixa',
};

/**
 * O segmento de cada categoria do cadastro. A cota de FIDC fica em "fundos", como no sistema
 * anterior: a marca de crédito privado da operação é que decide a análise.
 */
export const CATEGORY_SEGMENTS: Record<string, Segment> = {
  cri: 'credito_privado',
  cra: 'credito_privado',
  debenture: 'credito_privado',
  ccb: 'credito_privado',
  cci: 'credito_privado',
  nota_comercial: 'credito_privado',
  titulo_bancario: 'credito_privado',
  credito_outro: 'credito_privado',
  titulo_publico: 'titulos_publicos',
  cota_fidc: 'fundos',
  cota_fii: 'fundos',
  cota_fundo: 'fundos',
  acao: 'renda_variavel',
  participacao: 'renda_variavel',
  opcao: 'renda_variavel',
  derivativo: 'renda_variavel',
  imovel: 'imoveis',
  caixa: 'caixa',
};

export interface BaseLineInput {
  block: string;
  description: string;
  issuerCnpj: string | null;
  indexer: string | null;
  maturity: string | null;
  marketValue: number;
  fields: Record<string, unknown>;
}

const parseRate = (value: unknown): number | null => {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const n = Number(String(value).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

/**
 * As linhas viram posições do pré-trade. O caixa vira uma linha só (regra 26 do pacote); um
 * bloco que não está na tabela é recusado em vez de cair num segmento qualquer.
 */
export function toPretradePositions(lines: BaseLineInput[]): {
  positions: PretradePosition[];
  unknownBlocks: string[];
} {
  const positions: PretradePosition[] = [];
  const unknown = new Set<string>();
  let cash = 0;
  let hasCash = false;
  for (const line of lines) {
    const segment = BLOCK_SEGMENTS[line.block];
    if (!segment) {
      unknown.add(line.block);
      continue;
    }
    if (segment === 'caixa') {
      cash += line.marketValue;
      hasCash = true;
      continue;
    }
    positions.push({
      segment,
      description: line.description,
      issuer: line.issuerCnpj,
      indexer: line.indexer,
      marketValue: line.marketValue,
      rate: parseRate(line.fields.coupom),
      maturity: line.maturity,
    });
  }
  if (hasCash) {
    positions.push({
      segment: 'caixa',
      description: 'Caixa',
      issuer: null,
      indexer: null,
      marketValue: cash,
      rate: null,
      maturity: null,
    });
  }
  return { positions, unknownBlocks: [...unknown] };
}
