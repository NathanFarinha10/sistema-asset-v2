export interface SearchItem {
  id: string;
  label: string;
  group: string;
  href: string;
  /** Texto extra que também casa com a busca (ISIN, CNPJ, ticker, seção). */
  keywords?: string;
}

/** Minúsculas e sem acento: "operação" acha "operacao" e vice-versa. */
export function normalizeForSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Filtra os itens da busca global. Todas as palavras digitadas precisam aparecer no rótulo
 * ou nas palavras-chave; o que começa pela busca vem primeiro.
 */
export function searchItems<T extends SearchItem>(items: T[], query: string, limit = 30): T[] {
  const terms = normalizeForSearch(query).split(/\s+/).filter(Boolean);
  if (terms.length === 0) return items.slice(0, limit);

  const scored = items
    .map((item) => {
      const label = normalizeForSearch(item.label);
      const haystack = `${label} ${normalizeForSearch(item.keywords ?? '')}`;
      const matches = terms.every((term) => haystack.includes(term));
      const score = label.startsWith(terms[0]) ? 0 : label.includes(terms[0]) ? 1 : 2;
      return { item, matches, score };
    })
    .filter((entry) => entry.matches);

  scored.sort((a, b) => a.score - b.score);
  return scored.slice(0, limit).map((entry) => entry.item);
}
