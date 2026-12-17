import type { DocumentStanding } from '@shared/domain/fundDocuments';

import { OBLIGATION_CATEGORY_LABELS, type ObligationCategory } from './governance';

/**
 * O histórico do fundo, da gestora ou do ativo (Governança › Histórico): tudo que já aconteceu na
 * agenda e nos documentos dele, do mais recente para o mais antigo. Função pura: o que for futuro
 * e pendente é da Agenda, não do histórico.
 *
 * Três tipos de linha:
 * - `documento`: regulamento, contrato, comunicado, relatório... com a situação dele hoje (vigente,
 *   substituído, vencido, retirado) e o arquivo, quando há;
 * - `vencimento`: uma ocorrência de evento já finalizada, cancelada ou atrasada;
 * - `evento`: o evento da agenda criado ou encerrado (a regra, não o vencimento).
 */

export type HistoryKind = 'documento' | 'vencimento' | 'evento';

export interface HistoryEntry {
  id: string;
  kind: HistoryKind;
  /** AAAA-MM-DD: a data do documento, o vencimento ou o dia em que o evento foi criado/encerrado. */
  date: string;
  title: string;
  /** O tipo do documento ou a categoria do evento, por extenso. */
  detail: string | null;
  /** Documento: `vigente`, `a_vencer`, `sem_validade`, `vencido`, `substituido`, `retirado` ou
   *  `publicado`. Vencimento: `cumprida`, `cancelada` ou `atrasada`. Evento: `criado` ou `encerrado`. */
  status: string;
  /** Só documento: `comunicado` ou `gestao`. */
  group: string | null;
  actor: string | null;
  /** Quando foi registrado (ISO), para quem quiser a hora. */
  recordedAt: string | null;
  note: string | null;
  /** Só documento: tem arquivo para baixar. */
  hasFile: boolean;
  fileName: string | null;
  validUntil: string | null;
}

export interface HistoryDocument {
  id: string;
  group: string;
  type: string;
  title: string;
  refDate: string;
  summary: string | null;
  validTo: string | null;
  fileName: string | null;
  fileSha256: string | null;
  createdBy: string | null;
  createdAt: Date;
  withdrawnAt: Date | null;
  withdrawReason: string | null;
}

export interface HistoryOccurrence {
  id: string;
  dueDate: string;
  status: string;
  closedAt: Date | null;
  closedBy: string | null;
  closeNote: string | null;
  seriesTitle: string;
  seriesCategory: string;
}

export interface HistorySeries {
  id: string;
  title: string;
  category: string;
  createdAt: Date;
  createdBy: string | null;
  stoppedAt: Date | null;
  stoppedBy: string | null;
  stopReason: string | null;
}

const day = (value: Date) => value.toISOString().slice(0, 10);

const KIND_ORDER: Record<HistoryKind, number> = { documento: 0, vencimento: 1, evento: 2 };

export function buildHistory(input: {
  documents: readonly HistoryDocument[];
  standings: ReadonlyMap<string, DocumentStanding>;
  occurrences: readonly HistoryOccurrence[];
  series: readonly HistorySeries[];
  people: ReadonlyMap<string, string>;
  today: string;
  /** O nome do tipo de documento no vocabulário do sujeito (fundo, gestora ou ativo). */
  typeLabel: (type: string) => string;
}): HistoryEntry[] {
  const who = (id: string | null) => (id ? (input.people.get(id) ?? null) : null);
  const entries: HistoryEntry[] = [];

  for (const d of input.documents) {
    entries.push({
      id: d.id,
      kind: 'documento',
      date: d.refDate,
      title: d.title,
      detail: input.typeLabel(d.type),
      status: input.standings.get(d.id) ?? 'vigente',
      group: d.group,
      actor: who(d.createdBy),
      recordedAt: d.createdAt.toISOString(),
      note: d.withdrawnAt ? (d.withdrawReason ?? null) : d.summary,
      hasFile: d.fileSha256 !== null,
      fileName: d.fileName,
      validUntil: d.validTo,
    });
  }

  for (const o of input.occurrences) {
    // O que está pendente e ainda não venceu é da Agenda; só entra o que já aconteceu.
    if (o.status === 'pendente' && o.dueDate >= input.today) continue;
    entries.push({
      id: o.id,
      kind: 'vencimento',
      date: o.dueDate,
      title: o.seriesTitle,
      detail:
        OBLIGATION_CATEGORY_LABELS[o.seriesCategory as ObligationCategory] ?? o.seriesCategory,
      status: o.status === 'pendente' ? 'atrasada' : o.status,
      group: null,
      actor: who(o.closedBy),
      recordedAt: o.closedAt?.toISOString() ?? null,
      note: o.closeNote,
      hasFile: false,
      fileName: null,
      validUntil: null,
    });
  }

  for (const s of input.series) {
    const detail = OBLIGATION_CATEGORY_LABELS[s.category as ObligationCategory] ?? s.category;
    entries.push({
      id: `${s.id}:criado`,
      kind: 'evento',
      date: day(s.createdAt),
      title: s.title,
      detail,
      status: 'criado',
      group: null,
      actor: who(s.createdBy),
      recordedAt: s.createdAt.toISOString(),
      note: null,
      hasFile: false,
      fileName: null,
      validUntil: null,
    });
    if (s.stoppedAt) {
      entries.push({
        id: `${s.id}:encerrado`,
        kind: 'evento',
        date: day(s.stoppedAt),
        title: s.title,
        detail,
        status: 'encerrado',
        group: null,
        actor: who(s.stoppedBy),
        recordedAt: s.stoppedAt.toISOString(),
        note: s.stopReason,
        hasFile: false,
        fileName: null,
        validUntil: null,
      });
    }
  }

  return entries.sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
      (b.recordedAt ?? '').localeCompare(a.recordedAt ?? '') ||
      a.id.localeCompare(b.id),
  );
}
