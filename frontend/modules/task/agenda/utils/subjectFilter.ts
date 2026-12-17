import {
  SUBJECT_KINDS,
  type AgendaOverview,
  type SeriesRow,
  type SubjectKind,
} from '../schemas/agenda.schemas';

/** O filtro "Referente a" da Agenda da casa: o tipo de sujeito, e depois um deles. */
export const KIND_FILTER_LABELS: Record<SubjectKind, string> = {
  fundo: 'Fundos',
  gestora: 'Gestoras',
  ativo: 'Ativos',
};

/** O nome de um sujeito, no singular, para o seletor ("Todos os fundos"). */
export const SUBJECT_SINGULAR: Record<SubjectKind, string> = {
  fundo: 'Fundo',
  gestora: 'Gestora',
  ativo: 'Ativo',
};
export const SUBJECT_ALL_LABELS: Record<SubjectKind, string> = {
  fundo: 'Todos os fundos',
  gestora: 'Todas as gestoras',
  ativo: 'Todos os ativos com evento',
};

/** O tipo vindo da URL; nada (a casa toda) quando ausente ou desconhecido. */
export const parseKind = (value: string | null): SubjectKind | null =>
  SUBJECT_KINDS.find((kind) => kind === value) ?? null;

/**
 * Restringe a agenda ao tipo de sujeito. Contratos a vencer e liquidações são só do fundo: somem
 * quando o filtro é gestora ou ativo. Sem filtro, a agenda sai como veio.
 */
export function filterAgenda(agenda: AgendaOverview, kind: SubjectKind | null): AgendaOverview {
  if (!kind) return agenda;
  return {
    ...agenda,
    ocorrencias: agenda.ocorrencias.filter((o) => o.obrigacao.sujeito.tipo === kind),
    contratos: kind === 'fundo' ? agenda.contratos : [],
    liquidacoes: kind === 'fundo' ? agenda.liquidacoes : [],
  };
}

/** Os eventos cadastrados do tipo de sujeito; todos quando não há filtro. */
export function filterSeries(rows: SeriesRow[], kind: SubjectKind | null): SeriesRow[] {
  return kind ? rows.filter((row) => row.sujeito.tipo === kind) : rows;
}
