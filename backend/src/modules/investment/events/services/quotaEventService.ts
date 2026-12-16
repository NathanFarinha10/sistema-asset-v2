import { openApprovalRequest, pendingApprovalKeys } from '@shared/database/approvalRequests';
import { assertFundsInScope, fundIdsInScope } from '@shared/database/managerScope';
import type { ApprovalExecutor } from '@shared/domain/approvals';
import { dayInSaoPaulo } from '@shared/domain/calendar';
import { filterByFund, type ManagerScope } from '@shared/domain/managerScope';
import { AppError } from '@shared/errors';

import * as repository from '../repositories/quotaEventRepository';
import { mergeEventEdit, type QuotaEventPatch } from '../utils/quotaEventEdit';
import {
  adjustQuota,
  checkDraft,
  eventCandidates,
  periodReturn,
  QUOTA_EVENT_KIND_LABELS,
  readEventList,
  type EventDraft,
  type QuotaEvent,
  type QuotaEventKind,
} from '@shared/domain/quotaEvents';

/**
 * Gestão › Backoffice › Eventos, fase A: eventos de cota (decisões do usuário de 12/11/2026).
 * Lançar e anular pedem a aprovação de outra pessoa; a série só sugere candidatos; os eventos do
 * sistema anterior entram como registrados, marcados como "sem segundo olho". O evento é só o
 * registro aprovado: nada é lançado em carteira nem em caixa (o livro de transações saiu do sistema).
 */

export const QUOTA_EVENT_REQUEST = 'evento_de_cota';
export const QUOTA_EVENT_ANNULMENT = 'anulacao_de_evento_de_cota';
export const QUOTA_EVENT_EDIT = 'edicao_de_evento_de_cota';
/** Uma chave só por evento: anular ou editar, um pedido de cada vez. */
const eventOpenKey = (id: string) => `anulacao:${id}`;
const MAX_EVENTS_PER_REQUEST = 1000;

const classNotFound = () =>
  new AppError('Subclasse não encontrada.', 404, { code: 'CLASSE_NAO_ENCONTRADA' });
const br = (iso: string) => iso.split('-').reverse().join('/');
const brl = (value: number | null) =>
  value === null ? '—' : value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const plain = (value: number | null, digits = 8) =>
  value === null ? '—' : value.toLocaleString('pt-BR', { maximumFractionDigits: digits });

const asQuotaEvent = (e: {
  date: string;
  kind: string;
  amount: number | null;
  perQuota: number | null;
  factor: number | null;
}): QuotaEvent => ({
  date: e.date,
  kind: e.kind as QuotaEventKind,
  amount: e.amount,
  perQuota: e.perQuota,
  factor: e.factor,
});

/**
 * Escopo por gestora: o fundo é de uma gestora da pessoa? Sem `scope` (executor de aprovação, job)
 * não confere: só a requisição HTTP traz um escopo.
 */
async function assertInScope(scope: ManagerScope | undefined, fundId: string) {
  if (scope) await assertFundsInScope(scope, [fundId]);
}

async function labelOf(classId: string, scope?: ManagerScope) {
  const label = (await repository.classes()).find((c) => c.classId === classId);
  if (!label) throw classNotFound();
  await assertInScope(scope, label.fundId);
  return label;
}

/** O que o evento é, numa linha, para a lista de aprovação. */
const describe = (e: EventDraft) =>
  e.kind === 'grupamento'
    ? `fator ${plain(e.factor, 6)}`
    : `${brl(e.amount)}${e.perQuota !== null ? ` (${plain(e.perQuota)} por cota)` : ''}`;

export const quotaEventService = {
  /** As subclasses com os eventos, o retorno bruto e o ajustado, e os candidatos da série. */
  async overview(scope?: ManagerScope) {
    const [allClasses, counts, all, allowed] = await Promise.all([
      repository.classes(),
      repository.portfolioCounts(),
      repository.events({ activeOnly: true }),
      scope ? fundIdsInScope(scope) : Promise.resolve(null),
    ]);
    const classes = filterByFund(allClasses, allowed, (c) => c.fundId);
    const rows = [];
    for (const c of classes) {
      const events = all.filter((e) => e.classId === c.classId);
      if (!counts.get(c.classId) && events.length === 0) continue;
      const series = await repository.quotaSeries(c.classId);
      const adjusted = adjustQuota(series, events.map(asQuotaEvent));
      rows.push({
        ...c,
        portfolios: series.length,
        first: series[0]?.date ?? null,
        last: series[series.length - 1]?.date ?? null,
        events: events.length,
        withoutSecondEye: events.filter((e) => !e.secondEye).length,
        paid: events.reduce((total, e) => total + (e.amount ?? 0), 0),
        skipped: adjusted.skipped.length,
        rawReturn: periodReturn(series),
        adjustedReturn: periodReturn(adjusted.series),
        candidates: eventCandidates(series, events).length,
      });
    }
    return rows;
  },

  /** A série da subclasse: a cota do arquivo, a ajustada, os eventos e os candidatos. */
  async classDetail(classId: string, scope?: ManagerScope) {
    const label = await labelOf(classId, scope);
    const [series, stored, pendingNew, pendingAnnul, pendingEdit] = await Promise.all([
      repository.quotaSeries(classId),
      repository.events({ classId }),
      pendingApprovalKeys(QUOTA_EVENT_REQUEST),
      pendingApprovalKeys(QUOTA_EVENT_ANNULMENT),
      pendingApprovalKeys(QUOTA_EVENT_EDIT),
    ]);
    const active = stored.filter((e) => !e.annulledAt);
    const adjusted = adjustQuota(series, active.map(asQuotaEvent));
    const people = await repository.userNames(
      stored.flatMap((e) => [e.requestedBy, e.approvedBy, e.annulledBy]),
    );
    return {
      label,
      series,
      adjusted,
      events: stored,
      people,
      candidates: eventCandidates(series, active),
      rawReturn: periodReturn(series),
      adjustedReturn: periodReturn(adjusted.series),
      pendingRequests: [...pendingNew.entries()]
        .filter(([key]) => key.startsWith(`evento:${classId}:`))
        .map(([, id]) => id),
      /** Pedido aberto sobre o evento: de anulação ou de edição. */
      pendingAnnulments: new Map(
        [...pendingAnnul.entries(), ...pendingEdit.entries()].map(([key, id]) => [
          key.replace('anulacao:', ''),
          id,
        ]),
      ),
    };
  },

  /** Lê a lista colada e confere cada linha contra a série e os eventos da subclasse. */
  async preview(
    classId: string,
    kind: 'amortizacao' | 'rendimento',
    text: string,
    scope?: ManagerScope,
  ) {
    await labelOf(classId, scope);
    const list = readEventList(text);
    const [series, stored] = await Promise.all([
      repository.quotaSeries(classId),
      repository.events({ classId, activeOnly: true }),
    ]);
    const today = dayInSaoPaulo(new Date());
    const lines = list.events.map((line) => ({
      date: line.date,
      perQuota: line.perQuota,
      check: checkDraft(
        { date: line.date, kind, amount: null, perQuota: line.perQuota, factor: null },
        series,
        stored,
        today,
      ),
    }));
    return { lines, errors: list.errors };
  },

  /** Pede o lançamento de um ou mais eventos da subclasse: outra pessoa aprova. */
  async request(
    classId: string,
    kind: QuotaEventKind,
    drafts: {
      date: string;
      amount: number | null;
      perQuota: number | null;
      factor: number | null;
    }[],
    note: string | null,
    reason: string,
    by: string | null,
    scope?: ManagerScope,
  ) {
    if (!by) throw new AppError('Não autenticado', 401, { code: 'UNAUTHENTICATED' });
    const label = await labelOf(classId, scope);
    if (drafts.length === 0 || drafts.length > MAX_EVENTS_PER_REQUEST) {
      throw new AppError(`Envie de 1 a ${MAX_EVENTS_PER_REQUEST} eventos por pedido.`, 400, {
        code: 'LISTA_INVALIDA',
      });
    }
    if (new Set(drafts.map((d) => d.date)).size !== drafts.length) {
      throw new AppError('Há data repetida na lista.', 400, { code: 'DATA_REPETIDA' });
    }
    const [series, stored] = await Promise.all([
      repository.quotaSeries(classId),
      repository.events({ classId, activeOnly: true }),
    ]);
    const today = dayInSaoPaulo(new Date());
    const events: EventDraft[] = [];
    for (const draft of drafts) {
      const check = checkDraft({ ...draft, kind }, series, stored, today);
      if (!check.ok) throw new AppError(check.message, 400, { code: check.code });
      events.push(check.event);
    }
    const dates = events.map((e) => e.date).sort();
    const total = events.reduce((sum, e) => sum + (e.amount ?? 0), 0);
    const before = adjustQuota(series, stored.map(asQuotaEvent));
    const after = adjustQuota(series, [...stored.map(asQuotaEvent), ...events]);
    const pct = (value: number | null) =>
      value === null
        ? '—'
        : `${(value * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`;
    const requestId = await openApprovalRequest({
      kind: QUOTA_EVENT_REQUEST,
      subjectType: 'classe',
      subjectId: classId,
      subjectLabel: `${label.fundName} › ${label.className}: ${
        events.length === 1
          ? `${QUOTA_EVENT_KIND_LABELS[kind]} de ${br(events[0].date)}`
          : `${events.length} eventos (${QUOTA_EVENT_KIND_LABELS[kind]})`
      }`,
      fundId: label.fundId,
      payload: { class_id: classId, fund_id: label.fundId, kind, events, note },
      before: {
        itens: [
          { rotulo: 'Tipo', valor: QUOTA_EVENT_KIND_LABELS[kind] },
          { rotulo: 'Eventos', valor: String(events.length) },
          {
            rotulo: 'Período',
            valor:
              dates.length === 1
                ? br(dates[0])
                : `${br(dates[0])} a ${br(dates[dates.length - 1])}`,
          },
          ...(kind === 'grupamento'
            ? [{ rotulo: 'Fator', valor: plain(events[0].factor, 6) }]
            : [{ rotulo: 'Total pago', valor: brl(total) }]),
          ...events.slice(0, 12).map((e) => ({ rotulo: br(e.date), valor: describe(e) })),
          ...(events.length > 12
            ? [{ rotulo: '…', valor: `e mais ${events.length - 12} evento(s)` }]
            : []),
          { rotulo: 'Retorno da série hoje', valor: pct(periodReturn(before.series)) },
          { rotulo: 'Retorno com estes eventos', valor: pct(periodReturn(after.series)) },
        ],
      },
      after: {
        efeito:
          'Os eventos passam a valer na cota ajustada da subclasse: o valor pago deixa de aparecer como perda no retorno. A cota do arquivo não muda.',
      },
      reason,
      requestedBy: by,
      openKey: `evento:${classId}:${kind}:${dates[0]}:${events.length}`,
    });
    return { requestId, events: events.length };
  },

  /** Pede a anulação de um evento: outra pessoa aprova, e o evento fica no histórico. */
  async requestAnnulment(id: string, reason: string, by: string | null, scope?: ManagerScope) {
    if (!by) throw new AppError('Não autenticado', 401, { code: 'UNAUTHENTICATED' });
    const event = await repository.findEvent(id);
    if (!event)
      throw new AppError('Evento não encontrado.', 404, { code: 'EVENTO_NAO_ENCONTRADO' });
    await assertInScope(scope, event.fundId);
    if (event.annulledAt) {
      throw new AppError('O evento já foi anulado.', 409, { code: 'EVENTO_ANULADO' });
    }
    const label = await labelOf(event.classId);
    const kind = event.kind as QuotaEventKind;
    const requestId = await openApprovalRequest({
      kind: QUOTA_EVENT_ANNULMENT,
      subjectType: 'evento_de_cota',
      subjectId: id,
      subjectLabel: `${label.fundName} › ${label.className}: anular ${QUOTA_EVENT_KIND_LABELS[kind]} de ${br(event.date)}`,
      fundId: event.fundId,
      payload: { event_id: id, class_id: event.classId },
      before: {
        itens: [
          { rotulo: 'Tipo', valor: QUOTA_EVENT_KIND_LABELS[kind] },
          { rotulo: 'Data', valor: br(event.date) },
          { rotulo: 'Valor', valor: describe({ ...asQuotaEvent(event), kind }) },
          {
            rotulo: 'Origem',
            valor: event.source === 'sistema_anterior' ? 'Sistema anterior' : 'Lançado aqui',
          },
        ],
      },
      after: {
        efeito:
          'O evento deixa de valer na cota ajustada e fica no histórico como anulado, com o motivo.',
      },
      reason,
      requestedBy: by,
      openKey: eventOpenKey(id),
    });
    return { requestId };
  },

  /**
   * Pede a edição de um evento vigente (data, valor ou fator): outra pessoa aprova. Aprovado, o
   * evento antigo fica anulado no histórico e o novo entra no lugar.
   */
  async requestEdit(
    id: string,
    patch: QuotaEventPatch,
    note: string | null | undefined,
    reason: string,
    by: string | null,
    scope?: ManagerScope,
  ) {
    if (!by) throw new AppError('Não autenticado', 401, { code: 'UNAUTHENTICATED' });
    const event = await repository.findEvent(id);
    if (!event)
      throw new AppError('Evento não encontrado.', 404, { code: 'EVENTO_NAO_ENCONTRADO' });
    await assertInScope(scope, event.fundId);
    if (event.annulledAt) {
      throw new AppError('O evento já foi anulado.', 409, { code: 'EVENTO_ANULADO' });
    }
    const label = await labelOf(event.classId);
    const kind = event.kind as QuotaEventKind;
    const draft = mergeEventEdit({ ...asQuotaEvent(event), kind }, patch);
    const [series, others] = await Promise.all([
      repository.quotaSeries(event.classId),
      repository.events({ classId: event.classId, activeOnly: true }),
    ]);
    const check = checkDraft(
      draft,
      series,
      others.filter((e) => e.id !== id),
      dayInSaoPaulo(new Date()),
    );
    if (!check.ok) throw new AppError(check.message, 400, { code: check.code });
    const nextNote = note === undefined ? event.note : note;
    const requestId = await openApprovalRequest({
      kind: QUOTA_EVENT_EDIT,
      subjectType: 'evento_de_cota',
      subjectId: id,
      subjectLabel: `${label.fundName} › ${label.className}: editar ${QUOTA_EVENT_KIND_LABELS[kind]} de ${br(event.date)}`,
      fundId: event.fundId,
      payload: {
        event_id: id,
        class_id: event.classId,
        fund_id: event.fundId,
        event: check.event,
        note: nextNote,
      },
      before: {
        itens: [
          { rotulo: 'Tipo', valor: QUOTA_EVENT_KIND_LABELS[kind] },
          { rotulo: 'Data hoje', valor: br(event.date) },
          { rotulo: 'Valor hoje', valor: describe({ ...asQuotaEvent(event), kind }) },
          { rotulo: 'Data nova', valor: br(check.event.date) },
          { rotulo: 'Valor novo', valor: describe(check.event) },
        ],
      },
      after: {
        efeito:
          'O evento atual fica anulado no histórico, com o motivo, e o evento com os dados novos passa a ajustar a cota da subclasse.',
      },
      reason,
      requestedBy: by,
      openKey: eventOpenKey(id),
    });
    return { requestId };
  },
};

/** O executor do pedido de lançamento, registrado no `app.ts`. */
export const quotaEventExecutor: ApprovalExecutor = {
  kind: QUOTA_EVENT_REQUEST,
  label: 'Evento de cota',
  capability: 'lancar_evento',
  whereToSee: (request) => `/operacao/backoffice/eventos?classe=${request.subjectId}`,
  async execute(request) {
    const payload = request.payload as {
      class_id: string;
      fund_id: string;
      kind: QuotaEventKind;
      events: EventDraft[];
      note: string | null;
    };
    // Confere de novo: outro pedido pode ter lançado o mesmo dia desde este.
    const [series, stored] = await Promise.all([
      repository.quotaSeries(payload.class_id),
      repository.events({ classId: payload.class_id, activeOnly: true }),
    ]);
    const today = dayInSaoPaulo(new Date());
    for (const event of payload.events) {
      const check = checkDraft(event, series, stored, today);
      if (!check.ok) throw new AppError(check.message, 409, { code: check.code });
    }
    const created = await repository.createEvents(
      payload.events.map((event) => ({
        fundId: payload.fund_id,
        classId: payload.class_id,
        date: event.date,
        kind: payload.kind,
        amount: event.amount,
        perQuota: event.perQuota,
        factor: event.factor,
        note: payload.note,
        source: 'manual',
        secondEye: true,
        requestedBy: request.requestedBy,
        approvedBy: request.approvedBy,
        approvalId: null,
      })),
    );
    return { classe_id: payload.class_id, eventos: created.length };
  },
};

/** O executor do pedido de edição, registrado no `app.ts`. */
export const quotaEventEditExecutor: ApprovalExecutor = {
  kind: QUOTA_EVENT_EDIT,
  label: 'Edição de evento de cota',
  capability: 'lancar_evento',
  whereToSee: (request) =>
    `/operacao/backoffice/eventos?classe=${(request.payload as { class_id?: string }).class_id ?? ''}`,
  async execute(request) {
    const payload = request.payload as {
      event_id: string;
      class_id: string;
      fund_id: string;
      event: EventDraft;
      note: string | null;
    };
    const old = await repository.findEvent(payload.event_id);
    if (!old) throw new AppError('Evento não encontrado.', 404, { code: 'EVENTO_NAO_ENCONTRADO' });
    if (old.annulledAt) {
      throw new AppError('O evento já foi anulado.', 409, { code: 'EVENTO_ANULADO' });
    }
    // Confere de novo: a série ou os outros eventos podem ter mudado desde o pedido.
    const [series, others] = await Promise.all([
      repository.quotaSeries(payload.class_id),
      repository.events({ classId: payload.class_id, activeOnly: true }),
    ]);
    const check = checkDraft(
      payload.event,
      series,
      others.filter((e) => e.id !== payload.event_id),
      dayInSaoPaulo(new Date()),
    );
    if (!check.ok) throw new AppError(check.message, 409, { code: check.code });
    const created = await repository.replaceEvent({
      oldId: payload.event_id,
      by: request.approvedBy,
      reason: `Editado: ${request.reason}`,
      now: new Date(),
      next: {
        fundId: payload.fund_id,
        classId: payload.class_id,
        date: check.event.date,
        kind: check.event.kind,
        amount: check.event.amount,
        perQuota: check.event.perQuota,
        factor: check.event.factor,
        note: payload.note,
        source: 'manual',
        secondEye: true,
        requestedBy: request.requestedBy,
        approvedBy: request.approvedBy,
        approvalId: null,
      },
    });
    return { evento_id: created.id, evento_anterior_id: payload.event_id };
  },
};

/** O executor do pedido de anulação, registrado no `app.ts`. */
export const quotaEventAnnulmentExecutor: ApprovalExecutor = {
  kind: QUOTA_EVENT_ANNULMENT,
  label: 'Anulação de evento de cota',
  capability: 'lancar_evento',
  whereToSee: (request) =>
    `/operacao/backoffice/eventos?classe=${(request.payload as { class_id?: string }).class_id ?? ''}`,
  async execute(request) {
    const payload = request.payload as { event_id: string };
    const event = await repository.findEvent(payload.event_id);
    if (!event)
      throw new AppError('Evento não encontrado.', 404, { code: 'EVENTO_NAO_ENCONTRADO' });
    if (event.annulledAt) {
      throw new AppError('O evento já foi anulado.', 409, { code: 'EVENTO_ANULADO' });
    }
    await repository.annulEvent({
      id: event.id,
      by: request.approvedBy,
      reason: request.reason,
      now: new Date(),
    });
    return { evento_id: event.id };
  },
};
