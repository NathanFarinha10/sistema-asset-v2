import type { InstrumentSnapshot } from '../repositories/instrumentRepository';

import { foldLabel } from '@shared/domain/identity';

/**
 * Qualidade do cadastro (arquitetura de páginas › Cadastro: a seção abre em "com pendência").
 *
 * - `sem_identificador`: nenhum código de mercado; só o rótulo de uma fonte, ou nada. A
 *   próxima linha de carteira dele não casa sozinha.
 * - `uniao_pendente`: aparece numa proposta de união que o analista ainda não decidiu.
 * - `cota_sem_cnpj`: cota sem CNPJ do fundo e sem ISIN; a identidade precisa vir da CVM.
 */
export const QUALITY_ISSUES = ['sem_identificador', 'uniao_pendente', 'cota_sem_cnpj'] as const;
export type QualityIssue = (typeof QUALITY_ISSUES)[number];

const QUOTA_CATEGORIES = new Set(['cota_fidc', 'cota_fii', 'cota_fundo']);

export function qualityIssues(instrument: InstrumentSnapshot): QualityIssue[] {
  const issues: QualityIssue[] = [];
  const marketIds = instrument.identifiers.filter((i) => i.kind !== 'rotulo_fonte');
  if (instrument.category !== 'caixa' && marketIds.length === 0) issues.push('sem_identificador');
  // Só quem entra na união está pendente; o destino possível de outra proposta, não.
  if (instrument.pendingUnions.some((union) => union.role === 'MEMBER')) {
    issues.push('uniao_pendente');
  }
  if (
    QUOTA_CATEGORIES.has(instrument.category) &&
    !instrument.issuerCnpj &&
    !instrument.identifiers.some((i) => i.kind === 'isin')
  ) {
    issues.push('cota_sem_cnpj');
  }
  return issues;
}

export interface CatalogFilter {
  search?: string;
  category?: string;
  desk?: string;
  /** CNPJ do emissor (a página do emissor lista os papéis dele). */
  issuerCnpj?: string;
  /** `com_pendencia` = qualquer pendência; ou uma pendência específica. */
  issue?: 'com_pendencia' | QualityIssue;
  page: number;
  perPage: number;
}

export interface CatalogItem extends InstrumentSnapshot {
  issues: QualityIssue[];
}

export interface CatalogPage {
  items: CatalogItem[];
  total: number;
  totalPages: number;
  page: number;
  perPage: number;
  /** Contagens sobre o recorte de busca, categoria e mesa, antes do filtro de pendência. */
  issueCounts: Record<'com_pendencia' | QualityIssue, number>;
}

const matchesSearch = (instrument: InstrumentSnapshot, term: string): boolean => {
  if (!term) return true;
  const haystack = [instrument.name, ...instrument.identifiers.map((i) => i.value)].map(foldLabel);
  return haystack.some((value) => value.includes(term));
};

/**
 * A lista do cadastro: busca por nome ou por qualquer identificador, filtros, contagem das
 * pendências e paginação. Ordena pelo nome, como a pessoa procura.
 */
export function catalogPage(instruments: InstrumentSnapshot[], filter: CatalogFilter): CatalogPage {
  const term = foldLabel(filter.search ?? '');
  const scoped = instruments
    .filter((i) => !filter.category || i.category === filter.category)
    .filter((i) => !filter.desk || i.desk === filter.desk)
    .filter((i) => !filter.issuerCnpj || i.issuerCnpj === filter.issuerCnpj)
    .filter((i) => matchesSearch(i, term))
    .map((i): CatalogItem => ({ ...i, issues: qualityIssues(i) }));

  const issueCounts = {
    com_pendencia: scoped.filter((i) => i.issues.length > 0).length,
    sem_identificador: scoped.filter((i) => i.issues.includes('sem_identificador')).length,
    uniao_pendente: scoped.filter((i) => i.issues.includes('uniao_pendente')).length,
    cota_sem_cnpj: scoped.filter((i) => i.issues.includes('cota_sem_cnpj')).length,
  };

  const filtered = scoped
    .filter((i) => {
      if (!filter.issue) return true;
      if (filter.issue === 'com_pendencia') return i.issues.length > 0;
      return i.issues.includes(filter.issue);
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' }));

  const totalPages = Math.max(1, Math.ceil(filtered.length / filter.perPage));
  const page = Math.min(filter.page, totalPages);
  const start = (page - 1) * filter.perPage;
  return {
    items: filtered.slice(start, start + filter.perPage),
    total: filtered.length,
    totalPages,
    page,
    perPage: filter.perPage,
    issueCounts,
  };
}
