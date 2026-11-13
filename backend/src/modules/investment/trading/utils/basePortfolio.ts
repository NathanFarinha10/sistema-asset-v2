import { BLOCK_SEGMENTS, CATEGORY_SEGMENTS } from '@shared/domain/segments';

import type { PretradePosition } from './pretrade';

/**
 * Da carteira do administrador (linhas do XML ANBIMA ou da memória de cálculo) à carteira do
 * pré-trade. Puro. As tabelas abaixo são declaradas, não deduzidas: o bloco do XML diz o
 * segmento, e a categoria do cadastro diz o segmento de um ativo operado.
 */

// As duas tabelas moram em `shared/`: o enquadramento lê as mesmas.
export { BLOCK_SEGMENTS, CATEGORY_SEGMENTS };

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
