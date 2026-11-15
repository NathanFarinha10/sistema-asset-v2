import { openApprovalRequest, pendingApprovalKeys } from '@shared/database/approvalRequests';
import type { ApprovalExecutor } from '@shared/domain/approvals';
import { addBusinessDays, dayInSaoPaulo } from '@shared/domain/calendar';
import { AppError } from '@shared/errors';

import * as repository from '../repositories/assetEventRepository';
import {
  ASSET_EVENT_KIND_LABELS,
  checkAssetDraft,
  entriesForHolding,
  type AssetEventDraft,
  type AssetEventKind,
  type EventEntry,
} from '../utils/assetEvents';

/**
 * Operação › Backoffice › Eventos, fase B: eventos de ativos (decisões do usuário de
 * 15/11/2026). Um evento por ativo; lançar e anular pedem a aprovação de outra pessoa, e é na
 * aprovação que cada livro aberto que tinha o ativo na data com recebe os lançamentos.
 */

export const ASSET_EVENT_REQUEST = 'evento_de_ativo';
export const ASSET_EVENT_ANNULMENT = 'anulacao_de_evento_de_ativo';

const br = (iso: string) => iso.split('-').reverse().join('/');
const brl = (value: number) =>
  value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const plain = (value: number, digits = 8) =>
  value.toLocaleString('pt-BR', { maximumFractionDigits: digits });

const notFound = () =>
  new AppError('Evento não encontrado.', 404, { code: 'EVENTO_NAO_ENCONTRADO' });

export interface BookPlan {
  classId: string;
  fundId: string;
  fundName: string;
  className: string | null;
  quantity: number;
  amount: number;
  entries: EventEntry[];
}

/** O que o evento lançaria hoje: cada livro com o ativo na data com, a quantidade e o valor. */
async function plan(draft: AssetEventDraft) {
  const names = await repository.instrumentNames([draft.instrumentId]);
  const instrumentName = names.get(draft.instrumentId);
  if (!instrumentName) {
    throw new AppError('Ativo não encontrado no cadastro.', 404, {
      code: 'ATIVO_NAO_ENCONTRADO',
    });
  }
  const [holdings, labels] = await Promise.all([
    repository.holdingsAt(draft.instrumentId, draft.recordDate),
    repository.classes(),
  ]);
  const exDate = addBusinessDays(draft.recordDate, 1);
  const books: BookPlan[] = [];
  for (const holding of holdings) {
    const result = entriesForHolding(draft, holding, exDate, instrumentName);
    if (result.entries.length === 0) continue;
    const label = labels.find((l) => l.classId === holding.classId);
    books.push({
      classId: holding.classId,
      fundId: holding.fundId,
      fundName: label?.fundName ?? holding.fundId,
      className: label?.className ?? null,
      quantity: holding.quantity,
      amount: result.amount,
      entries: result.entries,
    });
  }
  const total = Math.round(books.reduce((sum, b) => sum + b.amount, 0) * 100) / 100;
  return { instrumentName, exDate, books, total };
}

async function check(draft: AssetEventDraft, status: 400 | 409) {
  const existing = await repository.events({ instrumentId: draft.instrumentId, activeOnly: true });
  const result = checkAssetDraft(draft, existing, dayInSaoPaulo(new Date()));
  if (!result.ok) throw new AppError(result.message, status, { code: result.code });
}

const noBook = () =>
  new AppError(
    'Nenhum livro aberto tinha este ativo no fim da data com: não há o que lançar.',
    409,
    { code: 'SEM_POSICAO_NA_DATA_COM' },
  );

export const assetEventService = {
  /** Os eventos lançados, com o que cada um gerou no livro, e os ativos que podem ter evento. */
  async overview() {
    const [stored, entries, instrumentIds, pendingNew, pendingAnnul] = await Promise.all([
      repository.events(),
      repository.allEventEntries(),
      repository.bookInstruments(),
      pendingApprovalKeys(ASSET_EVENT_REQUEST),
      pendingApprovalKeys(ASSET_EVENT_ANNULMENT),
    ]);
    const names = await repository.instrumentNames([
      ...instrumentIds,
      ...stored.map((e) => e.instrumentId),
    ]);
    const people = await repository.userNames(
      stored.flatMap((e) => [e.requestedBy, e.approvedBy, e.annulledBy]),
    );
    const pendingAnnulments = new Map(
      [...pendingAnnul.entries()].map(([key, id]) => [key.replace('anulacao_ativo:', ''), id]),
    );
    const summary = (eventId: string) => {
      const own = entries.filter(
        (e) => (e.sourceRef as { evento_ativo?: string } | null)?.evento_ativo === eventId,
      );
      const amount = own
        .flatMap((e) => e.legs)
        .filter((l) => l.account === 'caixa' || l.account === 'a_receber')
        .reduce((total, l) => total + Number(l.amount.toString()), 0);
      return {
        books: new Set(own.map((e) => e.classId)).size,
        amount: Math.round(amount * 100) / 100,
        reversed: own.length > 0 && own.every((e) => e.reversedBy !== null),
      };
    };
    return {
      events: stored.map((e) => ({
        ...e,
        instrumentName: names.get(e.instrumentId) ?? e.instrumentId,
        ...summary(e.id),
        pendingAnnulmentId: pendingAnnulments.get(e.id) ?? null,
      })),
      people,
      instruments: instrumentIds
        .map((id) => ({ id, name: names.get(id) ?? id }))
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
      pendingRequests: pendingNew.size,
    };
  },

  /** O evento por inteiro: os lançamentos de cada livro, com o estorno, se houver. */
  async detail(id: string) {
    const event = await repository.findEvent(id);
    if (!event) throw notFound();
    const [entries, labels, names, pendingAnnul] = await Promise.all([
      repository.entriesOfEvent(id),
      repository.classes(),
      repository.instrumentNames([event.instrumentId]),
      pendingApprovalKeys(ASSET_EVENT_ANNULMENT),
    ]);
    const people = await repository.userNames([
      event.requestedBy,
      event.approvedBy,
      event.annulledBy,
    ]);
    return {
      event: { ...event, instrumentName: names.get(event.instrumentId) ?? event.instrumentId },
      people,
      pendingAnnulmentId: pendingAnnul.get(`anulacao_ativo:${id}`) ?? null,
      entries: entries.map((entry) => {
        const label = labels.find((l) => l.classId === entry.classId);
        return {
          id: entry.id,
          classId: entry.classId,
          fundName: label?.fundName ?? entry.fundId,
          className: label?.className ?? null,
          kind: entry.kind,
          tradeDate: entry.tradeDate.toISOString().slice(0, 10),
          description: entry.description,
          reversed: entry.reversedBy !== null,
          legs: entry.legs.map((leg) => ({
            account: leg.account,
            quantity: leg.quantity === null ? null : Number(leg.quantity.toString()),
            amount: Number(leg.amount.toString()),
          })),
        };
      }),
    };
  },

  /** O que o evento lançaria, livro a livro, antes de pedir. Os problemas voltam como recusa. */
  async preview(draft: AssetEventDraft) {
    await check(draft, 400);
    return plan(draft);
  },

  /** Pede o lançamento do evento: outra pessoa aprova, e a aprovação lança no livro. */
  async request(draft: AssetEventDraft, note: string | null, reason: string, by: string | null) {
    if (!by) throw new AppError('Não autenticado', 401, { code: 'UNAUTHENTICATED' });
    await check(draft, 400);
    const p = await plan(draft);
    if (p.books.length === 0) throw noBook();
    const kindLabel = ASSET_EVENT_KIND_LABELS[draft.kind];
    const requestId = await openApprovalRequest({
      kind: ASSET_EVENT_REQUEST,
      subjectType: 'instrumento',
      subjectId: draft.instrumentId,
      subjectLabel: `${p.instrumentName}: ${kindLabel.toLowerCase()} com data com em ${br(draft.recordDate)}`,
      fundId: p.books.length === 1 ? p.books[0].fundId : null,
      payload: {
        instrument_id: draft.instrumentId,
        kind: draft.kind,
        record_date: draft.recordDate,
        payment_date: draft.paymentDate,
        per_unit: draft.perUnit,
        note,
      },
      before: {
        itens: [
          { rotulo: 'Ativo', valor: p.instrumentName },
          { rotulo: 'Tipo', valor: kindLabel },
          {
            rotulo: draft.kind === 'vencimento' ? 'Vencimento' : 'Data com',
            valor: br(draft.recordDate),
          },
          ...(draft.kind === 'vencimento' ? [] : [{ rotulo: 'Data ex', valor: br(p.exDate) }]),
          { rotulo: 'Pagamento', valor: br(draft.paymentDate) },
          { rotulo: 'Valor por unidade', valor: plain(draft.perUnit) },
          ...p.books.map((b) => ({
            rotulo: `${b.fundName}${b.className ? ` › ${b.className}` : ''}`,
            valor: `${plain(b.quantity, 6)} × ${plain(draft.perUnit)} = ${brl(b.amount)}`,
          })),
          { rotulo: 'Total', valor: brl(p.total) },
          ...(note ? [{ rotulo: 'Nota', valor: note }] : []),
        ],
      },
      after: {
        efeito:
          draft.kind === 'vencimento'
            ? 'A posição sai do livro de cada classe no vencimento, e o valor de resgate fica a receber até o pagamento. A posição é conferida de novo na aprovação.'
            : `O valor fica a receber na data ex e entra no caixa no pagamento${draft.kind === 'amortizacao' ? '; o custo do ativo cai pelo principal devolvido' : ''}. A posição é conferida de novo na aprovação.`,
      },
      reason,
      requestedBy: by,
      openKey: `evento_ativo:${draft.instrumentId}:${draft.kind}:${draft.recordDate}`,
    });
    return { requestId, books: p.books.length, total: p.total };
  },

  /** Pede a anulação: outra pessoa aprova, e os lançamentos do evento são estornados. */
  async requestAnnulment(id: string, reason: string, by: string | null) {
    if (!by) throw new AppError('Não autenticado', 401, { code: 'UNAUTHENTICATED' });
    const event = await repository.findEvent(id);
    if (!event) throw notFound();
    if (event.annulledAt) {
      throw new AppError('O evento já foi anulado.', 409, { code: 'EVENTO_ANULADO' });
    }
    const [names, entries] = await Promise.all([
      repository.instrumentNames([event.instrumentId]),
      repository.entriesOfEvent(id),
    ]);
    const name = names.get(event.instrumentId) ?? event.instrumentId;
    const kindLabel = ASSET_EVENT_KIND_LABELS[event.kind as AssetEventKind] ?? event.kind;
    const requestId = await openApprovalRequest({
      kind: ASSET_EVENT_ANNULMENT,
      subjectType: 'evento_de_ativo',
      subjectId: id,
      subjectLabel: `${name}: anular ${kindLabel.toLowerCase()} com data com em ${br(event.recordDate)}`,
      fundId: null,
      payload: { event_id: id },
      before: {
        itens: [
          { rotulo: 'Ativo', valor: name },
          { rotulo: 'Tipo', valor: kindLabel },
          { rotulo: 'Data com', valor: br(event.recordDate) },
          { rotulo: 'Pagamento', valor: br(event.paymentDate) },
          { rotulo: 'Valor por unidade', valor: plain(event.perUnit) },
          {
            rotulo: 'Lançamentos a estornar',
            valor: String(entries.filter((e) => e.reversedBy === null).length),
          },
        ],
      },
      after: {
        efeito:
          'Cada lançamento do evento recebe um estorno no livro, e o evento fica no histórico como anulado, com o motivo.',
      },
      reason,
      requestedBy: by,
      openKey: `anulacao_ativo:${id}`,
    });
    return { requestId };
  },
};

/** O executor do pedido de lançamento, registrado no `app.ts`. */
export const assetEventExecutor: ApprovalExecutor = {
  kind: ASSET_EVENT_REQUEST,
  label: 'Evento de ativo',
  capability: 'lancar_evento',
  whereToSee: () => '/operacao/backoffice/eventos?aba=ativos',
  async execute(request) {
    const payload = request.payload as {
      instrument_id: string;
      kind: AssetEventKind;
      record_date: string;
      payment_date: string;
      per_unit: number;
      note: string | null;
    };
    const draft: AssetEventDraft = {
      instrumentId: payload.instrument_id,
      kind: payload.kind,
      recordDate: payload.record_date,
      paymentDate: payload.payment_date,
      perUnit: payload.per_unit,
    };
    // Confere de novo: outro pedido pode ter lançado o mesmo evento, e a posição pode ter mudado.
    await check(draft, 409);
    const p = await plan(draft);
    if (p.books.length === 0) throw noBook();
    const created = await repository.createWithEntries({
      event: {
        ...draft,
        note: payload.note,
        requestedBy: request.requestedBy,
        approvedBy: request.approvedBy,
      },
      books: p.books.map((b) => ({ fundId: b.fundId, classId: b.classId, entries: b.entries })),
    });
    return {
      evento_id: created.id,
      livros: p.books.length,
      lancamentos: created.entries,
      total: p.total,
    };
  },
};

/** O executor do pedido de anulação, registrado no `app.ts`. */
export const assetEventAnnulmentExecutor: ApprovalExecutor = {
  kind: ASSET_EVENT_ANNULMENT,
  label: 'Anulação de evento de ativo',
  capability: 'lancar_evento',
  whereToSee: () => '/operacao/backoffice/eventos?aba=ativos',
  async execute(request) {
    const payload = request.payload as { event_id: string };
    const event = await repository.findEvent(payload.event_id);
    if (!event) throw notFound();
    if (event.annulledAt) {
      throw new AppError('O evento já foi anulado.', 409, { code: 'EVENTO_ANULADO' });
    }
    const result = await repository.annulWithReversals({
      id: event.id,
      by: request.approvedBy,
      reason: request.reason,
      now: new Date(),
    });
    return { evento_id: event.id, estornos: result.reversed };
  },
};
