import {
  deriveIdentity,
  isGenericDescription,
  type AnbimaAssetClass,
  type DataSource,
  type DerivedIdentifier,
} from '@shared/domain/identity';

import type { InstrumentCategory } from '../types/instrument.types';

import { suggestCategory } from './category';

/**
 * O rascunho do "Novo instrumento" a partir de uma linha de carteira sem par (pendência
 * "Papel do arquivo sem cadastro"). Puro. Os identificadores saem das mesmas regras da
 * ingestão (`shared/domain/identity`): cadastrado com eles, o papel casa na releitura. A
 * categoria é só sugerida; quem confirma é o analista.
 */

/** O bloco do XML como classe de ativo ANBIMA (o mesmo mapa da ingestão). */
const ASSET_CLASS_OF_BLOCK: Record<string, AnbimaAssetClass> = {
  titpublico: 'titpublico',
  titprivado: 'titprivado',
  acoes: 'acoes',
  opcoesacoes: 'opcoes',
  cotas: 'cotas',
  caixa: 'caixa',
  imoveis: 'imoveis',
};

export interface DraftLine {
  block: string;
  description: string;
  code: string | null;
  isin: string | null;
  issuerCnpj: string | null;
  /** A fonte da carteira (`xml_anbima` ou `memoria_de_calculo`): o rótulo é preso a ela. */
  source: DataSource;
}

export interface LineDraft {
  name: string;
  category: InstrumentCategory;
  issuerCnpj: string | null;
  identifiers: DerivedIdentifier[];
  /** ISIN da linha descartado por suspeito: não vira identificador. */
  discardedIsin: string | null;
}

export function draftFromLine(line: DraftLine, houseClassIsins: ReadonlySet<string>): LineDraft {
  const assetClass = ASSET_CLASS_OF_BLOCK[line.block] ?? 'outros';
  const { identifiers, discardedIsin } = deriveIdentity(
    {
      source: line.source,
      assetClass,
      description: line.description,
      isin: line.isin,
      code: line.code,
    },
    houseClassIsins,
  );
  // Descrição de preenchimento ("BR0000000000", "ATIVO") não é nome: o analista escreve.
  const description = line.description.trim().replace(/\s+/g, ' ');
  const filler = isGenericDescription(description) || /^BR0+$/i.test(description);
  return {
    name: filler ? '' : description,
    category: suggestCategory({
      assetClass,
      description: line.description,
      code: line.code,
      isin: line.isin,
    }),
    issuerCnpj: line.issuerCnpj?.replace(/\D/g, '') || null,
    identifiers,
    discardedIsin,
  };
}
