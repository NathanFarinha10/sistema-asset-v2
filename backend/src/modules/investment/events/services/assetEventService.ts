import { openApprovalRequest, pendingApprovalKeys } from '@shared/database/approvalRequests';
import type { ApprovalExecutor } from '@shared/domain/approvals';
import { addBusinessDays, dayInSaoPaulo } from '@shared/domain/calendar';
import { AppError } from '@shared/errors';

import * as repository from '../repositories/assetEventRepository';
import {
  ASSET_EVENT_KIND_LABELS,
  checkAssetDraft,
  type AssetEventDraft,
  type AssetEventKind,
} from '../utils/assetEvents';

/**
 * Operação › Backoffice › Eventos, fase B: eventos de ativos (decisões do usuário de
 * 15/11/2026). Um evento por ativo; lançar e anular pedem a aprovação de outra pessoa. O evento é
 * só o registro aprovado: nada é lançado em carteira nem em caixa (o livro de transações saiu do
 * sistema em 14/12/2026).
 */

export const ASSET_EVENT_REQUEST = 'evento_de_ativo';
export const ASSET_EVENT_ANNULMENT = 'anulacao_de_evento_de_ativo';

const br = (iso: string) => iso.split('-').reverse().join('/');
const plain = (value: number, digits = 8) =>
  value.toLocaleString('pt-BR', { maximumFractionDigits: digits });

const notFound = () =>
  new AppError('Evento não encontrado.', 404, { code: 'EVENTO_NAO_ENCONTRADO' });

/** O ativo do cadastro e a data ex (o dia útil seguinte à data com). */
async function describeAsset(draft: AssetEventDraft) {
  const names = await repository.instrumentNames([draft.instrumentId]);
  const instrumentName = names.get(draft.instrumentId);
  if (!instrumentName) {
    throw new AppError('Ativo não encontrado no cadastro.', 404, {
      code: 'ATIVO_NAO_ENCONTRADO',
    });
  }
  return { instrumentName, exDate: addBusinessDays(draft.recordDate, 1) };
}

async function check(draft: AssetEventDraft, status: 400 | 409) {
  const existing = await repository.events({ instrumentId: draft.instrumentId, activeOnly: true });
  const result = checkAssetDraft(draft, existing, dayInSaoPaulo(new Date()));
  if (!result.ok) throw new AppError(result.message, status, { code: result.code });
}

export const assetEventService = {
  /** Os eventos registrados e os ativos que podem ter evento. */
  async overview() {
    const [stored, instrumentIds, pendingNew, pendingAnnul] = await Promise.all([
      repository.events(),
      repository.carriedInstruments(),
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
    return {
      events: stored.map((e) => ({
        ...e,
        instrumentName: names.get(e.instrumentId) ?? e.instrumentId,
        pendingAnnulmentId: pendingAnnulments.get(e.id) ?? null,
      })),
      people,
      instruments: instrumentIds
        .map((id) => ({ id, name: names.get(id) ?? id }))
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
      pendingRequests: pendingNew.size,
    };
  },

  /** O evento por inteiro. */
  async detail(id: string) {
    const event = await repository.findEvent(id);
    if (!event) throw notFound();
    const [names, pendingAnnul] = await Promise.all([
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
    };
  },

  /** Confere o evento antes de pedir. Os problemas voltam como recusa. */
  async preview(draft: AssetEventDraft) {
    await check(draft, 400);
    return describeAsset(draft);
  },

  /** Pede o registro do evento: outra pessoa aprova. */
  async request(draft: AssetEventDraft, note: string | null, reason: string, by: string | null) {
    if (!by) throw new AppError('Não autenticado', 401, { code: 'UNAUTHENTICATED' });
    await check(draft, 400);
    const p = await describeAsset(draft);
    const kindLabel = ASSET_EVENT_KIND_LABELS[draft.kind];
    const requestId = await openApprovalRequest({
      kind: ASSET_EVENT_REQUEST,
      subjectType: 'instrumento',
      subjectId: draft.instrumentId,
      subjectLabel: `${p.instrumentName}: ${kindLabel.toLowerCase()} com data com em ${br(draft.recordDate)}`,
      fundId: null,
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
          ...(note ? [{ rotulo: 'Nota', valor: note }] : []),
        ],
      },
      after: {
        efeito:
          'O evento fica registrado para o ativo, com a data com, o pagamento e o valor por unidade. Nada é lançado em carteira nem em caixa.',
      },
      reason,
      requestedBy: by,
      openKey: `evento_ativo:${draft.instrumentId}:${draft.kind}:${draft.recordDate}`,
    });
    return { requestId };
  },

  /** Pede a anulação: outra pessoa aprova, e o evento fica no histórico. */
  async requestAnnulment(id: string, reason: string, by: string | null) {
    if (!by) throw new AppError('Não autenticado', 401, { code: 'UNAUTHENTICATED' });
    const event = await repository.findEvent(id);
    if (!event) throw notFound();
    if (event.annulledAt) {
      throw new AppError('O evento já foi anulado.', 409, { code: 'EVENTO_ANULADO' });
    }
    const names = await repository.instrumentNames([event.instrumentId]);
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
        ],
      },
      after: {
        efeito: 'O evento fica no histórico como anulado, com o motivo.',
      },
      reason,
      requestedBy: by,
      openKey: `anulacao_ativo:${id}`,
    });
    return { requestId };
  },
};

/** O executor do pedido de registro, registrado no `app.ts`. */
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
    // Confere de novo: outro pedido pode ter registrado o mesmo evento desde este.
    await check(draft, 409);
    await describeAsset(draft);
    const created = await repository.create({
      ...draft,
      note: payload.note,
      requestedBy: request.requestedBy,
      approvedBy: request.approvedBy,
    });
    return { evento_id: created.id };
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
    await repository.annul({
      id: event.id,
      by: request.approvedBy,
      reason: request.reason,
      now: new Date(),
    });
    return { evento_id: event.id };
  },
};
