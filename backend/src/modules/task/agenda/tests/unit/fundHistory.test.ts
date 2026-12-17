import { describe, expect, it } from 'vitest';

import type { DocumentStanding } from '@shared/domain/fundDocuments';

import {
  buildHistory,
  type HistoryDocument,
  type HistoryOccurrence,
  type HistorySeries,
} from '../../utils/fundHistory';
import { documentTypeLabel } from '../../utils/subjectDocuments';

const TODAY = '2026-12-17';
const PEOPLE = new Map([
  ['u1', 'Ana'],
  ['u2', 'Bruno'],
]);

const document = (over: Partial<HistoryDocument>): HistoryDocument => ({
  id: 'doc',
  group: 'gestao',
  type: 'regulamento',
  title: 'Regulamento',
  refDate: '2026-03-01',
  summary: null,
  validTo: null,
  fileName: null,
  fileSha256: null,
  createdBy: 'u1',
  createdAt: new Date('2026-03-02T12:00:00.000Z'),
  withdrawnAt: null,
  withdrawReason: null,
  ...over,
});
const occurrence = (over: Partial<HistoryOccurrence>): HistoryOccurrence => ({
  id: 'occ',
  dueDate: '2026-11-30',
  status: 'cumprida',
  closedAt: new Date('2026-11-29T15:00:00.000Z'),
  closedBy: 'u2',
  closeNote: null,
  seriesTitle: 'Informe mensal',
  seriesCategory: 'regulatorio',
  ...over,
});
const series = (over: Partial<HistorySeries>): HistorySeries => ({
  id: 'ser',
  title: 'Informe mensal',
  category: 'regulatorio',
  createdAt: new Date('2026-01-05T10:00:00.000Z'),
  createdBy: 'u1',
  stoppedAt: null,
  stoppedBy: null,
  stopReason: null,
  ...over,
});

const build = (input: {
  documents?: HistoryDocument[];
  occurrences?: HistoryOccurrence[];
  series?: HistorySeries[];
  standings?: Map<string, DocumentStanding>;
}) =>
  buildHistory({
    typeLabel: (type) => documentTypeLabel('fundo', type),
    documents: input.documents ?? [],
    standings: input.standings ?? new Map(),
    occurrences: input.occurrences ?? [],
    series: input.series ?? [],
    people: PEOPLE,
    today: TODAY,
  });

describe('o histórico do fundo', () => {
  it('documento: leva o tipo por extenso, a situação, o arquivo e quem guardou', () => {
    const [entry] = build({
      documents: [
        document({
          id: 'a',
          type: 'relatorio_gerencial',
          group: 'comunicado',
          fileName: 'r.pdf',
          fileSha256: 'x'.repeat(64),
        }),
      ],
      standings: new Map([['a', 'publicado']]),
    });
    expect(entry).toMatchObject({
      kind: 'documento',
      detail: 'Relatório gerencial',
      status: 'publicado',
      group: 'comunicado',
      actor: 'Ana',
      hasFile: true,
      fileName: 'r.pdf',
    });
  });

  it('documento retirado mostra o motivo da retirada, e não o resumo', () => {
    const [entry] = build({
      documents: [
        document({
          id: 'a',
          summary: 'Versão de março',
          withdrawnAt: new Date('2026-04-01T10:00:00.000Z'),
          withdrawReason: 'Arquivo errado',
        }),
      ],
      standings: new Map([['a', 'retirado']]),
    });
    expect(entry.status).toBe('retirado');
    expect(entry.note).toBe('Arquivo errado');
  });

  it('vencimento: o cumprido, o cancelado e o atrasado entram; o pendente futuro, não', () => {
    const entries = build({
      occurrences: [
        occurrence({ id: 'done', dueDate: '2026-11-30', status: 'cumprida' }),
        occurrence({
          id: 'canceled',
          dueDate: '2026-10-31',
          status: 'cancelada',
          closeNote: 'Fundo em liquidação',
        }),
        occurrence({
          id: 'late',
          dueDate: '2026-12-10',
          status: 'pendente',
          closedAt: null,
          closedBy: null,
        }),
        occurrence({
          id: 'future',
          dueDate: '2027-01-31',
          status: 'pendente',
          closedAt: null,
          closedBy: null,
        }),
        occurrence({
          id: 'today',
          dueDate: TODAY,
          status: 'pendente',
          closedAt: null,
          closedBy: null,
        }),
      ],
    });
    expect(entries.map((e) => [e.id, e.status])).toEqual([
      ['late', 'atrasada'],
      ['done', 'cumprida'],
      ['canceled', 'cancelada'],
    ]);
    expect(entries.find((e) => e.id === 'done')).toMatchObject({
      detail: 'Regulatório (CVM/B3)',
      actor: 'Bruno',
    });
  });

  it('evento: o criado e o encerrado viram duas linhas, com o motivo do encerramento', () => {
    const entries = build({
      series: [
        series({
          stoppedAt: new Date('2026-09-01T10:00:00.000Z'),
          stoppedBy: 'u2',
          stopReason: 'Passou a ser feito pelo administrador',
        }),
      ],
    });
    expect(entries.map((e) => [e.date, e.status, e.actor, e.note])).toEqual([
      ['2026-09-01', 'encerrado', 'Bruno', 'Passou a ser feito pelo administrador'],
      ['2026-01-05', 'criado', 'Ana', null],
    ]);
  });

  it('ordena do mais recente para o mais antigo, e no mesmo dia o documento vem primeiro', () => {
    const entries = build({
      documents: [
        document({ id: 'old', refDate: '2025-01-01' }),
        document({ id: 'same', refDate: '2026-11-30' }),
      ],
      occurrences: [occurrence({ id: 'occ', dueDate: '2026-11-30' })],
      series: [series({ id: 's', createdAt: new Date('2026-12-01T10:00:00.000Z') })],
    });
    expect(entries.map((e) => e.id)).toEqual(['s:criado', 'same', 'occ', 'old']);
  });

  it('sem nada, o histórico é vazio', () => {
    expect(build({})).toEqual([]);
  });
});
