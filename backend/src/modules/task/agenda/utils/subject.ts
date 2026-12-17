/**
 * De quem é o evento ou o documento da Agenda: de um fundo, de uma gestora ou de um ativo
 * (17/12/2026). Exatamente um por obrigação (CHECK na tabela). Funções puras.
 */

export const SUBJECT_KINDS = ['fundo', 'gestora', 'ativo'] as const;
export type SubjectKind = (typeof SUBJECT_KINDS)[number];

export interface Subject {
  kind: SubjectKind;
  id: string;
}

/** Os três identificadores como chegam na requisição (`fundo_id`, `gestora_id`, `ativo_id`). */
export interface SubjectIds {
  fundo_id?: string | null;
  gestora_id?: string | null;
  ativo_id?: string | null;
}

/** Quantos dos três vieram preenchidos. */
export const subjectCount = (ids: SubjectIds): number =>
  [ids.fundo_id, ids.gestora_id, ids.ativo_id].filter(Boolean).length;

/** O sujeito pedido; nada quando nenhum veio. Com mais de um, vale o primeiro (a borda recusa). */
export function subjectOf(ids: SubjectIds): Subject | null {
  if (ids.fundo_id) return { kind: 'fundo', id: ids.fundo_id };
  if (ids.gestora_id) return { kind: 'gestora', id: ids.gestora_id };
  if (ids.ativo_id) return { kind: 'ativo', id: ids.ativo_id };
  return null;
}

/** O sujeito de uma obrigação, pelas três colunas. */
export function subjectOfSeries(row: {
  fundId: string | null;
  managerUnitId: string | null;
  instrumentId: string | null;
}): Subject {
  if (row.fundId) return { kind: 'fundo', id: row.fundId };
  if (row.managerUnitId) return { kind: 'gestora', id: row.managerUnitId };
  // A CHECK da tabela garante exatamente um; sem os dois primeiros, é o ativo.
  return { kind: 'ativo', id: row.instrumentId ?? '' };
}

export const SUBJECT_LABELS: Record<SubjectKind, string> = {
  fundo: 'Fundo',
  gestora: 'Gestora',
  ativo: 'Ativo',
};
