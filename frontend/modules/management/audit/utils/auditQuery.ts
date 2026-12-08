import { z } from 'zod';

import {
  AUDIT_KINDS,
  AUDIT_OUTCOMES,
  type AuditEvent,
  type AuditKind,
  type AuditOutcome,
} from '../schemas/audit.schemas';

/**
 * Estado de Gestão › Auditoria na URL: `?busca=`, `?pessoa=`, `?tipo=`, `?resultado=`, `?area=`,
 * `?de=`, `?ate=` e `?pagina=`. Tudo opcional e combinável.
 */
export interface AuditState {
  search: string;
  personId: string | null;
  kind: AuditKind | null;
  outcome: AuditOutcome | null;
  area: string | null;
  from: string | null;
  to: string | null;
  page: number;
}

export const PAGE_SIZE = 50;

const uuid = z.uuid();
const kind = z.enum(AUDIT_KINDS);
const outcome = z.enum(AUDIT_OUTCOMES);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const area = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[A-Za-z0-9/_-]+$/);

export function parseAuditState(params: Pick<URLSearchParams, 'get'>): AuditState {
  const page = Number(params.get('pagina'));
  return {
    search: (params.get('busca') ?? '').trim().slice(0, 120),
    personId: uuid.safeParse(params.get('pessoa')).data ?? null,
    kind: kind.safeParse(params.get('tipo')).data ?? null,
    outcome: outcome.safeParse(params.get('resultado')).data ?? null,
    area: area.safeParse(params.get('area')).data ?? null,
    from: day.safeParse(params.get('de')).data ?? null,
    to: day.safeParse(params.get('ate')).data ?? null,
    page: Number.isInteger(page) && page >= 1 ? Math.min(page, 100000) : 1,
  };
}

/** Mudar qualquer filtro volta para a primeira página; mudar só a página mantém os filtros. */
export function withAuditState(current: URLSearchParams, change: Partial<AuditState>) {
  const next = new URLSearchParams(current);
  const set = (key: string, value: string | null) => {
    if (value === null || value === '') next.delete(key);
    else next.set(key, value);
  };
  if (change.search !== undefined) set('busca', change.search);
  if (change.personId !== undefined) set('pessoa', change.personId);
  if (change.kind !== undefined) set('tipo', change.kind);
  if (change.outcome !== undefined) set('resultado', change.outcome);
  if (change.area !== undefined) set('area', change.area);
  if (change.from !== undefined) set('de', change.from);
  if (change.to !== undefined) set('ate', change.to);
  const filtersChanged = Object.keys(change).some((key) => key !== 'page');
  if (change.page !== undefined) set('pagina', change.page > 1 ? String(change.page) : null);
  else if (filtersChanged) next.delete('pagina');
  return next;
}

/** Só os filtros, sem paginação: a mesma base da listagem e da exportação. */
export function toAuditFilterQuery(state: AuditState): URLSearchParams {
  const query = new URLSearchParams();
  if (state.search) query.set('busca', state.search);
  if (state.personId) query.set('pessoa_id', state.personId);
  if (state.kind) query.set('tipo', state.kind);
  if (state.outcome) query.set('resultado', state.outcome);
  if (state.area) query.set('area', state.area);
  if (state.from) query.set('de', state.from);
  if (state.to) query.set('ate', state.to);
  return query;
}

export function toAuditApiQuery(state: AuditState): URLSearchParams {
  const query = toAuditFilterQuery(state);
  query.set('pagina', String(state.page));
  query.set('por_pagina', String(PAGE_SIZE));
  return query;
}

export function hasAuditFilters(state: AuditState): boolean {
  return toAuditFilterQuery(state).size > 0;
}

/** Data e hora de São Paulo, como a pessoa lê: "08/12/2026 14:32:05". */
export function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    dateStyle: 'short',
    timeStyle: 'medium',
  })
    .format(date)
    .replace(',', '');
}

export const OUTCOME_LABELS: Record<AuditOutcome, string> = {
  ok: 'Feita',
  recusada: 'Recusada',
  erro: 'Com erro',
};

export const KIND_LABELS: Record<AuditKind, string> = { acao: 'Ação', acesso: 'Acesso' };

export const outcomeLabel = (value: string) => OUTCOME_LABELS[value as AuditOutcome] ?? value;

/** Quem agiu, na forma curta da tabela: o nome, ou o e-mail digitado quando não é uma pessoa. */
export const actorName = (event: AuditEvent) =>
  event.pessoa?.nome ?? event.pessoa?.email ?? 'Sem identificação';

/** Cabeçalhos pagináveis: quantas páginas há para o total e o tamanho da página. */
export const pageCount = (total: number, size = PAGE_SIZE) => Math.max(1, Math.ceil(total / size));
