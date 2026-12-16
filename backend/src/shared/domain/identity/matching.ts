import { deriveIdentity, ownerKey, type DerivedIdentifier, type SourceLine } from './derive';

/** A tabela de correspondência vigente, como a ingestão a consulta. */
export interface CorrespondenceIndex {
  /** `ownerKey` → instrumento. */
  owners: ReadonlyMap<string, string>;
  /** Instrumento → seus ISINs reais. */
  isinsOf: ReadonlyMap<string, ReadonlySet<string>>;
  /** CNPJ do fundo investido → as cotas dele no cadastro (um instrumento por subclasse). */
  quotasByCnpj?: ReadonlyMap<string, readonly string[]>;
}

export type MatchResult =
  | {
      status: 'matched';
      instrumentId: string;
      /** Identificadores da linha que ainda não têm dono e passam a ser do instrumento. */
      additions: DerivedIdentifier[];
      discardedIsin: string | null;
    }
  | { status: 'unmatched'; identifiers: DerivedIdentifier[]; discardedIsin: string | null }
  | {
      status: 'conflict';
      /** Dois instrumentos diferentes reivindicam identificadores da mesma linha. */
      instrumentIds: string[];
      identifiers: DerivedIdentifier[];
      discardedIsin: string | null;
    };

const STRENGTH: Record<DerivedIdentifier['kind'], number> = {
  isin: 0,
  selic_vencimento: 1,
  cetip: 2,
  matricula: 2,
  ticker: 3,
  rotulo_fonte: 4,
};

/**
 * Casa uma linha de carteira com o cadastro (pacote cadastro-mestre, regras 4 a 8).
 *
 * - O ISIN real vence. Na falta dele, o código (CETIP, ticker, matrícula) casa, **salvo**
 *   quando os dois lados têm ISIN real e eles diferem: são lotes, não o mesmo papel.
 * - O rótulo de uma fonte só casa com o rótulo da mesma fonte.
 * - Nada se move: identificador que já é de outro instrumento vira conflito, para alguém
 *   olhar. Linha sem par vira pendência "sem par" (ADR 0005), nunca instrumento automático.
 */
export function matchLine(
  line: SourceLine,
  index: CorrespondenceIndex,
  houseClassIsins: ReadonlySet<string>,
): MatchResult {
  const { identifiers, discardedIsin } = deriveIdentity(line, houseClassIsins);
  const lineIsins = new Set(identifiers.filter((i) => i.kind === 'isin').map((i) => i.value));

  const claims = new Set<string>();
  for (const identifier of [...identifiers].sort((a, b) => STRENGTH[a.kind] - STRENGTH[b.kind])) {
    const owner = index.owners.get(ownerKey(identifier));
    if (!owner) continue;
    if (identifier.kind !== 'isin' && lineIsins.size > 0) {
      const ownerIsins = index.isinsOf.get(owner);
      const otherLot = !!ownerIsins?.size && ![...lineIsins].some((isin) => ownerIsins.has(isin));
      if (otherLot) continue;
    }
    claims.add(owner);
  }

  // Cota com ISIN de preenchimento (BR0000000000) e sem ticker: o XML ainda traz o CNPJ do
  // fundo investido. Com uma cota só no cadastro, ela é a do papel; com várias (subclasses), a
  // linha continua sem par, porque escolher entre elas seria adivinhar.
  if (claims.size === 0 && identifiers.length === 0 && line.assetClass === 'cotas') {
    const cnpj = (line.issuerCnpj ?? '').replace(/\D/g, '');
    const quotas = cnpj.length === 14 ? (index.quotasByCnpj?.get(cnpj) ?? []) : [];
    if (quotas.length === 1) {
      return { status: 'matched', instrumentId: quotas[0], additions: [], discardedIsin };
    }
  }

  if (claims.size === 0) return { status: 'unmatched', identifiers, discardedIsin };
  if (claims.size > 1) {
    return { status: 'conflict', instrumentIds: [...claims], identifiers, discardedIsin };
  }

  const [instrumentId] = claims;
  const additions = identifiers.filter((identifier) => !index.owners.has(ownerKey(identifier)));
  return { status: 'matched', instrumentId, additions, discardedIsin };
}
