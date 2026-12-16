import type { AnbimaAssetClass, DataSource, IdentifierKind } from './types';

import {
  foldLabel,
  isCetipCode,
  isGenericDescription,
  isSuspiciousPrivateCreditIsin,
  isTicker,
  publicBondFromLabel,
  realIsin,
} from './identifiers';

/** Uma linha de carteira como chega de uma fonte, só com o que importa para a identidade. */
export interface SourceLine {
  source: DataSource;
  assetClass: AnbimaAssetClass;
  description: string;
  isin: string | null;
  code: string | null;
  /**
   * Cota de fundo: o CNPJ do fundo investido, que o XML traz mesmo quando o ISIN é de
   * preenchimento.
   */
  issuerCnpj?: string | null;
}

export interface DerivedIdentifier {
  kind: IdentifierKind;
  value: string;
  /** Só o `rotulo_fonte` é preso à fonte; os demais valem em qualquer fonte. */
  source: DataSource | null;
}

export interface DerivedIdentity {
  identifiers: DerivedIdentifier[];
  /** ISIN que veio na linha e foi descartado por ser suspeito (nunca vira identificador). */
  discardedIsin: string | null;
}

const upper = (value: string | null): string => (value ?? '').trim().toUpperCase();

const label = (line: SourceLine, value: string | null): DerivedIdentifier[] => {
  const text = (value ?? '').trim();
  if (!text || isGenericDescription(text) || /^BR0+$/.test(upper(text))) {
    return [];
  }
  // Guarda o rótulo como a fonte escreve (é o que a pessoa reconhece); a comparação é
  // sem acento, caixa ou espaço sobrando (`ownerKey`).
  return [{ kind: 'rotulo_fonte', value: text.replace(/\s+/g, ' '), source: line.source }];
};

/**
 * Os identificadores que uma linha de carteira carrega, segundo as regras do pacote
 * cadastro-mestre (regras 2 a 7):
 *
 * - caixa não se identifica por nada;
 * - título público, pelo ISIN da STN ou, sem ele, pelo tipo SELIC e o vencimento do nome;
 *   o código SELIC sozinho é só o tipo;
 * - título privado, pelo ISIN real (salvo o suspeito) e pelo código CETIP;
 * - ação e opção, pelo ISIN e pelo ticker; cota, pelo ISIN da subclasse;
 * - imóvel, pela matrícula;
 * - o que sobra é o rótulo daquela fonte, que só vale para ela.
 */
export function deriveIdentity(
  line: SourceLine,
  houseClassIsins: ReadonlySet<string>,
): DerivedIdentity {
  const identifiers: DerivedIdentifier[] = [];
  let discardedIsin: string | null = null;
  const isin = realIsin(line.isin);
  const code = upper(line.code) || null;

  switch (line.assetClass) {
    case 'caixa':
      return { identifiers: [], discardedIsin: null };

    case 'titpublico': {
      if (isin) {
        identifiers.push({ kind: 'isin', value: isin, source: null });
        break;
      }
      const bond = publicBondFromLabel(line.description);
      if (bond) {
        identifiers.push({
          kind: 'selic_vencimento',
          value: `${bond.selicCode}|${bond.maturity}`,
          source: null,
        });
        break;
      }
      identifiers.push(...label(line, line.description));
      break;
    }

    case 'titprivado': {
      if (isin && isSuspiciousPrivateCreditIsin(isin, houseClassIsins)) discardedIsin = isin;
      else if (isin) identifiers.push({ kind: 'isin', value: isin, source: null });
      // No XML, o `codativo` do título privado é sempre o código CETIP (100% das linhas),
      // mesmo fora do formato mais comum (`LNC002600044`). Na memória, só no formato.
      if (code && (isCetipCode(code) || line.source === 'xml_anbima')) {
        identifiers.push({ kind: 'cetip', value: code.replace(/-$/, ''), source: null });
      } else if (identifiers.length === 0) {
        identifiers.push(...label(line, line.code ?? line.description));
      }
      break;
    }

    case 'acoes':
    case 'opcoes': {
      if (isin) identifiers.push({ kind: 'isin', value: isin, source: null });
      if (code && isTicker(code)) identifiers.push({ kind: 'ticker', value: code, source: null });
      else if (identifiers.length === 0)
        identifiers.push(...label(line, line.code ?? line.description));
      break;
    }

    case 'imoveis': {
      if (code) identifiers.push({ kind: 'matricula', value: code, source: null });
      else identifiers.push(...label(line, line.description));
      break;
    }

    default: {
      if (isin) identifiers.push({ kind: 'isin', value: isin, source: null });
      if (code && isTicker(code)) identifiers.push({ kind: 'ticker', value: code, source: null });
      if (identifiers.length === 0) identifiers.push(...label(line, line.description));
    }
  }

  return { identifiers, discardedIsin };
}

/** Chave de dono: o rótulo carrega a fonte; os demais, não. */
export const ownerKey = (identifier: DerivedIdentifier): string =>
  identifier.kind === 'rotulo_fonte'
    ? `${identifier.kind}|${identifier.source ?? ''}|${foldLabel(identifier.value)}`
    : `${identifier.kind}|${identifier.value}`;
