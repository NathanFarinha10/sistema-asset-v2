import { asOfFromDates, planEndValidity, planRecordFact } from '@shared/database/bitemporal';
import { AppError } from '@shared/errors';

import * as context from '../repositories/equityContextRepository';
import * as repository from '../repositories/equityBookRepository';
import { simulateBook, type BookResult } from '../utils/book';
import { checkBook, type AllocationInput } from '../utils/bookRules';
import { equityReadService } from './equityReadService';

/**
 * Os books do Real Estate Equity: cenários de alocação sobre fluxos (pacote real-estate-equity,
 * regra 1.8). Criar e editar valem na hora, com autor e histórico; a lista de alocações substitui a
 * anterior, que fica guardada (ADR 0004). O book NÃO é posição: não tem valor, caixa nem aporte.
 */

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

const notFound = () => new AppError('Book não encontrado.', 404, { code: 'BOOK_NAO_ENCONTRADO' });

function rowAt<T extends { validFrom: Date; validTo: Date | null }>(rows: T[], at: Date) {
  return rows.find(
    (row) =>
      row.validFrom.getTime() <= at.getTime() &&
      (row.validTo === null || row.validTo.getTime() > at.getTime()),
  );
}

async function checkedInput(
  input: { name: string; notes?: string | null; allocations: readonly AllocationInput[] },
  knownAt: Date,
) {
  const withFlow = new Set(
    (await equityReadService.projectsWithFlow(knownAt)).map((p) => p.instrumentId),
  );
  const checked = checkBook(input, withFlow);
  if (!checked.ok) throw new AppError(checked.message, 400, { code: checked.code });
  return checked;
}

export interface BookView {
  id: string;
  name: string;
  notes: string | null;
  validFrom: Date;
  allocations: { instrumentId: string; name: string; stakePct: number }[];
  /** O que o cenário dá: nulo só se o book não tem alocação nenhuma. */
  result: BookResult | null;
  history: {
    id: string;
    name: string;
    allocations: number;
    validFrom: Date;
    validTo: Date | null;
    knownFrom: Date;
    recordedBy: string | null;
  }[];
}

export const equityBookService = {
  async list(asOf: string, knownAt = new Date()) {
    const view = asOfFromDates(asOf, undefined, knownAt);
    const books = await repository.booksAt({ validAt: view.validAt, knownAt });
    return books.map((b) => ({
      id: b.bookId,
      name: b.name,
      notes: b.notes,
      projects: b.allocations.length,
      validFrom: b.validFrom,
    }));
  },

  async get(bookId: string, asOf: string, knownAt = new Date()): Promise<BookView> {
    const view = asOfFromDates(asOf, undefined, knownAt);
    const book = await repository.bookAt(bookId, { validAt: view.validAt, knownAt });
    if (!book) throw notFound();

    const ids = book.allocations.map((a) => a.instrumentId);
    const [projects, names, history] = await Promise.all([
      equityReadService.loadProjects(ids, knownAt),
      context.instrumentNames(ids),
      repository.bookHistory(bookId),
    ]);
    const byId = new Map(projects.map((p) => [p.id, p]));
    const people = await repository.userNames(
      history.flatMap((h) => (h.recordedBy ? [h.recordedBy] : [])),
    );

    // Alocação cujo empreendimento perdeu o fluxo não some em silêncio: o `result` o aponta.
    const allocated = book.allocations.flatMap((a) => {
      const project = byId.get(a.instrumentId);
      return project ? [{ project, stakePct: a.stakePct }] : [];
    });
    return {
      id: bookId,
      name: book.name,
      notes: book.notes,
      validFrom: book.validFrom,
      allocations: book.allocations.map((a) => ({
        instrumentId: a.instrumentId,
        name: names.get(a.instrumentId) ?? a.instrumentId,
        stakePct: a.stakePct,
      })),
      result: allocated.length > 0 ? simulateBook(allocated, asOf.slice(0, 7)) : null,
      history: history.map((h) => ({
        ...h,
        recordedBy: h.recordedBy ? (people.get(h.recordedBy) ?? null) : null,
      })),
    };
  },

  async create(
    input: { name: string; notes?: string | null; allocations: readonly AllocationInput[] },
    by: string | null,
    now = new Date(),
  ): Promise<string> {
    const checked = await checkedInput(input, now);
    const bookId = await repository.createBookIdentity(by);
    const plan = planRecordFact([], {
      entityId: bookId,
      data: {
        name: checked.name,
        notes: checked.notes,
        allocations: checked.allocations,
        recordedBy: by,
      },
      validFrom: now,
      knownAt: now,
    });
    await repository.recordBook(bookId, plan);
    return bookId;
  },

  /**
   * Troca o nome, as observações e/ou a lista de alocações a partir de uma data (padrão: agora). O
   * que não vem não muda; a lista, quando vem, substitui a que valia.
   */
  async update(
    bookId: string,
    patch: { name?: string; notes?: string | null; allocations?: readonly AllocationInput[] },
    effectiveFrom: string | null,
    by: string | null,
    now = new Date(),
  ) {
    if (!(await repository.bookExists(bookId))) throw notFound();
    const known = await repository.knownVersions(bookId);
    const from = effectiveFrom ? day(effectiveFrom) : now;
    if (from.getTime() > now.getTime()) {
      throw new AppError('A mudança não pode valer a partir do futuro.', 400, {
        code: 'VIGENCIA_FUTURA',
      });
    }
    const base = rowAt(known, from);
    if (!base) {
      throw new AppError('O book não estava vigente nessa data.', 409, {
        code: 'BOOK_FORA_DE_VIGENCIA',
      });
    }
    const checked = await checkedInput(
      {
        name: patch.name ?? base.data.name,
        notes: patch.notes === undefined ? base.data.notes : patch.notes,
        allocations: patch.allocations ?? base.data.allocations,
      },
      now,
    );
    const unchanged =
      checked.name === base.data.name &&
      checked.notes === base.data.notes &&
      JSON.stringify(checked.allocations) === JSON.stringify(base.data.allocations);
    if (unchanged) {
      throw new AppError('Nada mudou: o book já é este.', 400, { code: 'SEM_MUDANCA' });
    }
    const plan = planRecordFact(known, {
      entityId: bookId,
      data: {
        name: checked.name,
        notes: checked.notes,
        allocations: checked.allocations,
        recordedBy: by,
      },
      validFrom: from,
      validTo: base.validTo,
      knownAt: now,
    });
    await repository.recordBook(bookId, plan);
  },

  /** Encerra o book: a vigência fecha e o histórico fica (o sistema anterior excluía). */
  async end(bookId: string, by: string | null, now = new Date()) {
    if (!(await repository.bookExists(bookId))) throw notFound();
    const known = await repository.knownVersions(bookId);
    if (!rowAt(known, now)) {
      throw new AppError('O book já está encerrado.', 409, { code: 'BOOK_JA_ENCERRADO' });
    }
    const plan = planEndValidity(known, { entityId: bookId, validTo: now, knownAt: now });
    await repository.recordBook(bookId, {
      closeKnowledge: plan.closeKnowledge,
      insert: plan.insert.map((row) => ({ ...row, data: { ...row.data, recordedBy: by } })),
    });
  },
};
