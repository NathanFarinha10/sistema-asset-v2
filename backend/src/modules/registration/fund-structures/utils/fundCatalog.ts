import type { FundSnapshot } from '../repositories/fundReadRepository';

/**
 * Pendências do cadastro de fundos que o próprio dado mostra:
 * - `sem_gestora`: nem ficha, nem carteira, nem nome único resolveram a gestora (§24);
 * - `tipo_de_classe_sugerido`: alguma subclasse tem o tipo só pelo nome, sem confirmação;
 * - `sem_tipo_anbima`: o tipo do fundo no leiaute ANBIMA não veio de fonte nenhuma.
 */
export const FUND_ISSUES = ['sem_gestora', 'tipo_de_classe_sugerido', 'sem_tipo_anbima'] as const;
export type FundIssue = (typeof FUND_ISSUES)[number];

export function fundIssues(fund: FundSnapshot): FundIssue[] {
  const issues: FundIssue[] = [];
  if (!fund.managerCnpj) issues.push('sem_gestora');
  if (fund.classes.some((c) => c.kindSource === 'nome')) issues.push('tipo_de_classe_sugerido');
  if (!fund.anbimaTypeCode) issues.push('sem_tipo_anbima');
  return issues;
}

/** A subclasse já tinha encerrado na data de referência? */
export const isClassClosed = (fundClass: { validTo: Date | null }, validAt: Date): boolean =>
  fundClass.validTo !== null && fundClass.validTo.getTime() <= validAt.getTime();

const fold = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

export interface FundFilter {
  search?: string;
  managerCnpj?: string;
  issue?: 'com_pendencia' | FundIssue;
}

export type FundCatalogItem = FundSnapshot & { issues: FundIssue[] };

/**
 * A lista de fundos: busca por nome, CNPJ, ISIN de subclasse ou nome em qualquer fonte; filtro
 * por gestora e pendência. São dezenas de fundos: a lista vem inteira, ordenada pelo nome.
 */
export function fundCatalog(
  funds: FundSnapshot[],
  filter: FundFilter,
): { items: FundCatalogItem[]; issueCounts: Record<'com_pendencia' | FundIssue, number> } {
  const term = fold(filter.search?.trim() ?? '').replace(/[./-]/g, '');
  const scoped = funds
    .filter((f) => !filter.managerCnpj || f.managerCnpj === filter.managerCnpj)
    .filter((f) => {
      if (!term) return true;
      const haystack = [
        f.name,
        f.cnpj,
        ...f.labels.map((l) => l.value),
        ...f.classes.flatMap((c) => c.identifiers.map((i) => i.value)),
      ].map((v) => fold(v).replace(/[./-]/g, ''));
      return haystack.some((v) => v.includes(term));
    })
    .map((f): FundCatalogItem => ({ ...f, issues: fundIssues(f) }));

  const issueCounts = {
    com_pendencia: scoped.filter((f) => f.issues.length > 0).length,
    sem_gestora: scoped.filter((f) => f.issues.includes('sem_gestora')).length,
    tipo_de_classe_sugerido: scoped.filter((f) => f.issues.includes('tipo_de_classe_sugerido'))
      .length,
    sem_tipo_anbima: scoped.filter((f) => f.issues.includes('sem_tipo_anbima')).length,
  };

  const items = scoped
    .filter((f) => {
      if (!filter.issue) return true;
      if (filter.issue === 'com_pendencia') return f.issues.length > 0;
      return f.issues.includes(filter.issue);
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' }));
  return { items, issueCounts };
}
