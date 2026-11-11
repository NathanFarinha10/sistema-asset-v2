/**
 * Unir cadastros (ADR 0005 e adendo de 10/11/2026; pacote cadastro-mestre, regra 11): os
 * identificadores da origem passam para o destino, que mantém nome, categoria e mesa; a origem
 * sai; e o que apontava para a origem passa a apontar para o destino. O registro da união
 * guarda o que moveu, para a separação desfazer exatamente isso.
 */

export interface MergeSide {
  id: string;
  name: string;
  mold: string;
}

export type MergeCheck = { ok: true } | { ok: false; code: string; message: string };

/** A união faz sentido? O mesmo papel não muda de molde econômico de um cadastro para o outro. */
export function checkMerge(origins: MergeSide[], target: MergeSide): MergeCheck {
  if (origins.length === 0) {
    return { ok: false, code: 'UNIAO_VAZIA', message: 'Escolha o cadastro que entra na união.' };
  }
  if (origins.some((origin) => origin.id === target.id)) {
    return {
      ok: false,
      code: 'MESMO_CADASTRO',
      message: 'O cadastro que fica não pode estar entre os que saem.',
    };
  }
  if (new Set(origins.map((origin) => origin.id)).size !== origins.length) {
    return { ok: false, code: 'ORIGEM_REPETIDA', message: 'O mesmo cadastro aparece duas vezes.' };
  }
  const other = origins.find((origin) => origin.mold !== target.mold);
  if (other) {
    return {
      ok: false,
      code: 'MOLDES_DIFERENTES',
      message: `"${other.name}" e "${target.name}" têm moldes diferentes: não são o mesmo papel. Corrija a categoria antes, se ela estiver errada.`,
    };
  }
  return { ok: true };
}

export interface IdentifierRef {
  rowId: string;
  kind: string;
  value: string;
  source: string;
}

/**
 * O que acontece com cada identificador da origem: os que o destino ainda não tem são movidos;
 * os que ele já tem (mesmo tipo, valor e fonte) só saem da origem.
 */
export function planIdentifierMove(
  originIdentifiers: IdentifierRef[],
  targetIdentifiers: IdentifierRef[],
): { move: IdentifierRef[]; drop: IdentifierRef[] } {
  const key = (i: IdentifierRef) => `${i.kind}|${i.value}|${i.source}`;
  const owned = new Set(targetIdentifiers.map(key));
  const move: IdentifierRef[] = [];
  const drop: IdentifierRef[] = [];
  for (const identifier of originIdentifiers) {
    if (owned.has(key(identifier))) drop.push(identifier);
    else {
      move.push(identifier);
      owned.add(key(identifier));
    }
  }
  return { move, drop };
}

/** O que a união moveu, gravado em `instrument_merges.moved`. */
// `type`, e não `interface`, para caber no JSON do Prisma.
export type MergeRecord = {
  /** Linhas de identificador da origem que tiveram o conhecimento fechado. */
  closedIdentifierRows: string[];
  /** Linhas de identificador abertas no destino. */
  openedIdentifierRows: string[];
  /** Linhas de versão da origem fechadas, e o resto reaberto até o instante da união. */
  closedVersionRows: string[];
  openedVersionRows: string[];
  /** Ids reapontados da origem para o destino, por tabela. */
  repointed: Record<string, string[]>;
};

/** Quantas referências a união moveu, para a pessoa conferir antes de aprovar e depois. */
export function repointedCount(record: Pick<MergeRecord, 'repointed'>): number {
  return Object.values(record.repointed).reduce((sum, ids) => sum + ids.length, 0);
}
