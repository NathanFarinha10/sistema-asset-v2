/**
 * A tabela de correspondência (ADR 0005): como cada fonte chama cada coisa. Junta os
 * identificadores vigentes de instrumentos, fundos e subclasses numa lista só, com busca, filtros
 * e paginação. Função pura.
 */

export const ENTITY_TYPES = ['instrumento', 'fundo', 'classe'] as const;
export type EntityType = (typeof ENTITY_TYPES)[number];

export interface Correspondence {
  /** O id da linha do identificador (para encerrar). */
  id: string;
  entityType: EntityType;
  entityId: string;
  entityName: string;
  kind: string;
  value: string;
  source: string;
  firstSeenOn: Date | null;
  lastSeenOn: Date | null;
  validFrom: Date;
}

export interface CorrespondenceFilter {
  search?: string;
  source?: string;
  kind?: string;
  entityType?: EntityType;
  page: number;
  perPage: number;
}

const fold = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

/** Os mais fortes primeiro: é por eles que o papel casa. */
const KIND_ORDER = ['isin', 'selic_vencimento', 'cetip', 'matricula', 'ticker', 'chave_provisoria'];
const rank = (kind: string) => {
  const index = KIND_ORDER.indexOf(kind);
  return index === -1 ? KIND_ORDER.length : index;
};

export interface CorrespondencePage {
  items: Correspondence[];
  total: number;
  totalPages: number;
  page: number;
  perPage: number;
  /** Quantas correspondências de cada fonte há no recorte da busca, antes do filtro de fonte. */
  bySource: Record<string, number>;
}

/**
 * A lista da tela: a busca casa com o código (sem acento, caixa ou espaço sobrando) ou com o
 * nome da entidade; ordena pela entidade e, dentro dela, do identificador mais forte ao rótulo.
 */
export function correspondencePage(
  rows: Correspondence[],
  filter: CorrespondenceFilter,
): CorrespondencePage {
  const term = fold(filter.search ?? '');
  const scoped = rows
    .filter((row) => !filter.entityType || row.entityType === filter.entityType)
    .filter((row) => !filter.kind || row.kind === filter.kind)
    .filter(
      (row) => !term || fold(row.value).includes(term) || fold(row.entityName).includes(term),
    );
  const bySource: Record<string, number> = {};
  for (const row of scoped) bySource[row.source] = (bySource[row.source] ?? 0) + 1;

  const filtered = scoped
    .filter((row) => !filter.source || row.source === filter.source)
    .sort(
      (a, b) =>
        a.entityName.localeCompare(b.entityName, 'pt-BR', { sensitivity: 'base' }) ||
        a.entityId.localeCompare(b.entityId) ||
        rank(a.kind) - rank(b.kind) ||
        a.value.localeCompare(b.value),
    );
  const totalPages = Math.max(1, Math.ceil(filtered.length / filter.perPage));
  const page = Math.min(filter.page, totalPages);
  const start = (page - 1) * filter.perPage;
  return {
    items: filtered.slice(start, start + filter.perPage),
    total: filtered.length,
    totalPages,
    page,
    perPage: filter.perPage,
    bySource,
  };
}

/** A posição da linha no arquivo, como o leitor a relata: `fundo[217]/linha[19]`. */
export function lineOrderOf(path: unknown): number | null {
  const match = /linha\[(\d+)\]/.exec(typeof path === 'string' ? path : '');
  return match ? Number(match[1]) : null;
}

/**
 * O identificador de uma linha sem par, como a ingestão o relata (`isin:BRX…`, `cetip:22G…`):
 * o tipo e o valor. O valor pode ter dois-pontos; só o primeiro separa.
 */
export function parseLineIdentifier(text: unknown): { kind: string; value: string } | null {
  if (typeof text !== 'string') return null;
  const at = text.indexOf(':');
  if (at <= 0 || at === text.length - 1) return null;
  return { kind: text.slice(0, at), value: text.slice(at + 1) };
}
