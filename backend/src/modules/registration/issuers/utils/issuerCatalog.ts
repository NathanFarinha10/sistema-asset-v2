import type { IssuerSnapshot } from '../repositories/issuerReadRepository';

/** `sem_nome`: o emissor só tem o CNPJ; o nome vem da Receita ou da CVM. */
export const ISSUER_ISSUES = ['sem_nome'] as const;
export type IssuerIssue = (typeof ISSUER_ISSUES)[number];

export const issuerIssues = (issuer: IssuerSnapshot): IssuerIssue[] =>
  issuer.name ? [] : ['sem_nome'];

export type IssuerCatalogItem = IssuerSnapshot & { issues: IssuerIssue[] };

/**
 * A lista de emissores: busca por nome ou CNPJ (com ou sem pontuação), filtro de pendência.
 * Os de nome conhecido vêm primeiro, pelo nome; os sem nome, pelo número de papéis.
 */
export function issuerCatalog(
  issuers: IssuerSnapshot[],
  filter: { search?: string; issue?: 'com_pendencia' | IssuerIssue },
): { items: IssuerCatalogItem[]; issueCounts: Record<'com_pendencia' | IssuerIssue, number> } {
  const fold = (value: string) =>
    value
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .toLowerCase()
      .replace(/[./-]/g, '');
  const term = fold(filter.search?.trim() ?? '');
  const scoped = issuers
    .filter((i) => !term || [i.cnpj, i.name ?? ''].some((v) => fold(v).includes(term)))
    .map((i): IssuerCatalogItem => ({ ...i, issues: issuerIssues(i) }));

  const withIssue = scoped.filter((i) => i.issues.length > 0).length;
  const items = scoped
    .filter((i) => !filter.issue || i.issues.length > 0)
    .sort((a, b) => {
      if (a.name && b.name) return a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' });
      if (a.name || b.name) return a.name ? -1 : 1;
      return b.instrumentCount - a.instrumentCount || a.cnpj.localeCompare(b.cnpj);
    });
  return { items, issueCounts: { com_pendencia: withIssue, sem_nome: withIssue } };
}
