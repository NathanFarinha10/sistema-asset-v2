import { randomUUID } from 'node:crypto';

import { openApprovalRequest } from '@shared/database/approvalRequests';
import { assertFundsInScope, fundIdsInScope } from '@shared/database/managerScope';
import { dayInSaoPaulo } from '@shared/domain/calendar';
import type { ApprovalExecutor } from '@shared/domain/approvals';
import {
  fundAllowed,
  FUND_OUT_OF_SCOPE_MESSAGE,
  type ManagerScope,
} from '@shared/domain/managerScope';
import { AppError } from '@shared/errors';

import * as repository from '../repositories/realEstateRepository';
import { holderFundOf } from '../utils/propertyHolder';
import {
  PROPOSAL_STAGE_LABELS,
  REAL_ESTATE_EVENT_LABELS,
  type NoteKind,
  type ProposalStage,
} from '../types/realEstate.types';
import {
  checkDebt,
  checkDebtSituation,
  checkInstallment,
  checkLawsuit,
  checkLawsuitStatus,
  checkPremises,
  checkRecurring,
  deriveDebts,
  deriveFinance,
  deriveLawsuits,
} from '../utils/realEstateFinance';
import { buildRealEstateView, type PropertyRow } from '../utils/realEstateView';
import { cashflow, checkLedgerEntry, deriveLedger } from '../utils/realEstateLedger';
import {
  checkAdvance,
  checkBlock,
  checkCreateProposal,
  checkEndLease,
  checkLease,
  checkRecuse,
  checkReverse,
  checkSale,
  checkSetStatus,
  checkUnblock,
  deriveCommercialState,
  deriveProposals,
  isOpen,
  liveEvents,
  proposalsToRecuse,
  type Check,
  type CommercialView,
  type Proposal,
  type StoredEvent,
} from '../utils/realEstateFlow';
import type {
  CreateProposalBody,
  DebtBody,
  EndLeaseBody,
  InstallmentBody,
  LeaseBody,
  LawsuitBody,
  LedgerBody,
  PremisesBody,
  StatusBody,
  RecurringBody,
  SaleBody,
} from '../schemas/realEstateSchemas';

/**
 * Gestão › Monitoramento › Imóveis: a visão dos imóveis pela carteira e o ciclo comercial deles
 * (propostas, venda, bloqueio, anotação), tudo por fatos que só se acrescentam. Aprovar a proposta
 * e registrar ou estornar a venda passam pelo segundo olho (quem pede não aprova).
 */

export const PROPOSAL_APPROVAL = 'imovel_proposta_aprovada';
export const SALE_REQUEST = 'imovel_venda';
export const SALE_REVERSAL = 'imovel_venda_estorno';

const fail = (status: number, code: string, message: string) =>
  new AppError(message, status, { code });
const notFound = () => fail(404, 'IMOVEL_NAO_ENCONTRADO', 'Imóvel não encontrado no cadastro.');
const unauthenticated = () => fail(401, 'UNAUTHENTICATED', 'Não autenticado');

/** Um comando recusado pelas regras vira erro com o código estável. */
function assertOk(check: Check, status = 409): void {
  if (!check.ok) throw fail(status, check.code, check.message);
}

const br = (iso: string | null) => (iso ? iso.split('-').reverse().join('/') : 'sem data');
const brl = (value: number | null) =>
  value === null
    ? 'sem valor'
    : value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** Os fatos, as propostas e o estado de um imóvel, na data. */
function stateOf(
  events: StoredEvent[],
  situation: PropertyRow['situation'],
  today: string,
): { proposals: Proposal[]; view: CommercialView } {
  const proposals = deriveProposals(events, today);
  return { proposals, view: deriveCommercialState(events, proposals, situation) };
}

async function situationOf(instrumentId: string, date: string, knownAt: Date) {
  const properties = await repository.realEstateProperties();
  const property = properties.find((p) => p.instrumentId === instrumentId);
  if (!property) throw notFound();
  const { entries, classLatest } = await repository.propertyEntries([instrumentId], date, knownAt);
  const row = buildRealEstateView([property], entries, classLatest).rows[0];
  return row;
}

async function context(instrumentId: string, now = new Date()) {
  const today = dayInSaoPaulo(now);
  const row = await situationOf(instrumentId, today, now);
  const events = await repository.eventsOf(instrumentId, now);
  return { today, row, events, ...stateOf(events, row.situation, today) };
}

const proposalLabel = (proposal: Proposal) => `${proposal.client}, ${brl(proposal.value)}`;

export const realEstateService = {
  /**
   * Escopo por gestora: o imóvel pertence ao fundo que o tem na carteira, e o fundo à gestora. O
   * imóvel de um fundo fora do escopo (ou que nunca esteve numa carteira) é recusado com 403; o que
   * não existe no cadastro passa, e a rota responde "não encontrado".
   */
  async assertPropertyInScope(instrumentId: string, scope: ManagerScope, now = new Date()) {
    if (scope.all) return;
    if (!(await repository.propertyName(instrumentId))) return;
    const { entries } = await repository.propertyEntries([instrumentId], dayInSaoPaulo(now), now);
    const fundId = holderFundOf(entries);
    if (fundId === null) throw fail(403, 'FORA_DA_GESTORA', FUND_OUT_OF_SCOPE_MESSAGE);
    await assertFundsInScope(scope, [fundId]);
  },

  /** O mesmo para a proposta, pelo imóvel a que ela pertence. */
  async assertProposalInScope(proposalId: string, scope: ManagerScope) {
    const instrumentId = await repository.proposalOwner(proposalId);
    if (instrumentId) await this.assertPropertyInScope(instrumentId, scope);
  },

  /** O mesmo para o fato do ciclo comercial (estorno), pelo imóvel dele. */
  async assertEventInScope(eventId: string, scope: ManagerScope) {
    const event = await repository.findEvent(eventId);
    if (event) await this.assertPropertyInScope(event.instrumentId, scope);
  },

  /**
   * Todos os imóveis com o que a carteira conta e o estado comercial que os fatos dão. Com `scope`,
   * só os imóveis dos fundos das gestoras da pessoa; os totais e os empreendimentos somam só eles.
   */
  async overview(params: { date: string; knownAt: Date; today: string; scope?: ManagerScope }) {
    const allProperties = await repository.realEstateProperties();
    const { entries, classLatest } = await repository.propertyEntries(
      allProperties.map((p) => p.instrumentId),
      params.date,
      params.knownAt,
    );
    const allowed = params.scope ? await fundIdsInScope(params.scope) : null;
    const everything = buildRealEstateView(allProperties, entries, classLatest);
    const visible = new Set(
      everything.rows.filter((r) => fundAllowed(allowed, r.fundId)).map((r) => r.instrumentId),
    );
    const properties =
      allowed === null ? allProperties : allProperties.filter((p) => visible.has(p.instrumentId));
    const view =
      allowed === null ? everything : buildRealEstateView(properties, entries, classLatest);
    const allEvents = await repository.eventsOf(null, params.knownAt);
    const byProperty = new Map<string, StoredEvent[]>();
    for (const event of allEvents) {
      byProperty.set(event.instrumentId, [...(byProperty.get(event.instrumentId) ?? []), event]);
    }
    const fundNames = await repository.fundNames([
      ...new Set(view.rows.flatMap((r) => (r.fundId ? [r.fundId] : []))),
    ]);
    const rows = view.rows.map((row) => {
      const events = byProperty.get(row.instrumentId) ?? [];
      const state = stateOf(events, row.situation, params.today);
      return {
        row,
        ...state,
        finance: deriveFinance(events, state.view.sale?.date ?? null, params.today),
      };
    });
    return { view, rows, fundNames: fundNames.funds };
  },

  /** O imóvel com as propostas e a linha do tempo, que mistura os fatos e as aparições na carteira. */
  async detail(instrumentId: string, now = new Date()) {
    const ctx = await context(instrumentId, now);
    const names = await repository.userNames(
      ctx.events.flatMap((e) => [e.recordedBy, e.requestedBy, e.approvedBy]),
    );
    const live = new Set(liveEvents(ctx.events).map((e) => e.id));
    const reversedBy = new Map(
      ctx.events.flatMap((e) => (e.reversesId ? [[e.reversesId, e] as const] : [])),
    );
    const fundNames = ctx.row.fundId
      ? await repository.fundNames([ctx.row.fundId])
      : { funds: new Map<string, string>() };
    return {
      row: ctx.row,
      view: ctx.view,
      proposals: ctx.proposals,
      fundName: ctx.row.fundId ? (fundNames.funds.get(ctx.row.fundId) ?? null) : null,
      timeline: ctx.events
        .filter((e) => e.kind !== 'estorno')
        .map((e) => ({
          event: e,
          label: REAL_ESTATE_EVENT_LABELS[e.kind],
          reversed: !live.has(e.id),
          reversal: reversedBy.get(e.id) ?? null,
          by: e.recordedBy ? (names.get(e.recordedBy) ?? null) : null,
          approvedBy: e.approvedBy ? (names.get(e.approvedBy) ?? null) : null,
        }))
        .sort(
          (a, b) =>
            (b.event.occurredOn ?? b.event.recordedAt.slice(0, 10)).localeCompare(
              a.event.occurredOn ?? a.event.recordedAt.slice(0, 10),
            ) || b.event.recordedAt.localeCompare(a.event.recordedAt),
        ),
    };
  },

  /** Os lançamentos do imóvel (despesas, custos e receitas realizados) e o fluxo de caixa deles. */
  async ledger(instrumentId: string, now = new Date()) {
    const name = await repository.propertyName(instrumentId);
    if (!name) throw notFound();
    const events = await repository.eventsOf(instrumentId, now);
    const entries = deriveLedger(events);
    const names = await repository.userNames(entries.map((e) => e.recordedBy));
    return {
      name,
      entries: entries.map((entry) => ({
        ...entry,
        by: entry.recordedBy ? (names.get(entry.recordedBy) ?? null) : null,
      })),
      flow: cashflow(entries),
    };
  },

  /** A ficha financeira do imóvel: premissas, despesas recorrentes, débitos, fluxo a receber e métricas. */
  async finance(instrumentId: string, now = new Date()) {
    const name = await repository.propertyName(instrumentId);
    if (!name) throw notFound();
    const today = dayInSaoPaulo(now);
    const events = await repository.eventsOf(instrumentId, now);
    const row = await situationOf(instrumentId, today, now);
    const { view } = stateOf(events, row.situation, today);
    return { name, finance: deriveFinance(events, view.sale?.date ?? null, today) };
  },

  /** As propostas de todos os imóveis, as em curso primeiro. */
  async proposals(params: { date: string; knownAt: Date; today: string; scope?: ManagerScope }) {
    const { rows } = await this.overview(params);
    const out = rows.flatMap(({ row, proposals }) =>
      proposals.map((proposal) => ({
        proposal,
        propertyName: row.name,
        propertyId: row.instrumentId,
      })),
    );
    return out.sort(
      (a, b) =>
        Number(isOpen(b.proposal)) - Number(isOpen(a.proposal)) ||
        b.proposal.createdOn.localeCompare(a.proposal.createdOn),
    );
  },

  /* ------------------------------------ comandos ------------------------------------ */

  async createProposal(instrumentId: string, input: CreateProposalBody, by: string | null) {
    if (!by) throw unauthenticated();
    const { today, view } = await context(instrumentId);
    assertOk(
      checkCreateProposal(
        view,
        { client: input.cliente, value: input.valor, validUntil: input.validade },
        today,
      ),
    );
    const proposalId = randomUUID();
    await repository.createEvents([
      {
        instrumentId,
        kind: 'proposta_criada',
        proposalId,
        occurredOn: today,
        data: {
          cliente: input.cliente,
          corretor: input.corretor,
          valor: input.valor,
          forma_pagamento: input.forma_pagamento,
          entrada: input.entrada,
          parcelas: input.parcelas,
          validade: input.validade,
          nota: input.nota,
        },
        recordedBy: by,
      },
    ]);
    return { proposalId };
  },

  /**
   * Avança a proposta uma etapa. Aprovar abre pedido (o segundo olho); as demais etapas se
   * registram direto.
   */
  async advanceProposal(
    proposalId: string,
    to: Exclude<ProposalStage, 'recebida' | 'vendida'>,
    note: string | null,
    by: string | null,
  ) {
    if (!by) throw unauthenticated();
    const instrumentId = await repository.proposalOwner(proposalId);
    if (!instrumentId) throw fail(404, 'PROPOSTA_NAO_ENCONTRADA', 'Proposta não encontrada.');
    const { today, row, proposals, view } = await context(instrumentId);
    const proposal = proposals.find((p) => p.id === proposalId);
    if (!proposal) throw fail(404, 'PROPOSTA_NAO_ENCONTRADA', 'Proposta não encontrada.');
    assertOk(checkAdvance(proposal, proposals, view, to));
    if (to === 'aprovada') {
      const requestId = await openApprovalRequest({
        kind: PROPOSAL_APPROVAL,
        subjectType: 'imovel',
        subjectId: instrumentId,
        subjectLabel: `${row.name}: aprovar a proposta de ${proposalLabel(proposal)}`,
        fundId: row.fundId,
        payload: { instrument_id: instrumentId, proposal_id: proposalId, note },
        before: {
          itens: [
            { rotulo: 'Imóvel', valor: row.name },
            { rotulo: 'Cliente', valor: proposal.client },
            { rotulo: 'Valor', valor: brl(proposal.value) },
            { rotulo: 'Etapa', valor: PROPOSAL_STAGE_LABELS[proposal.stage] },
            ...(note ? [{ rotulo: 'Nota', valor: note }] : []),
          ],
        },
        after: {
          efeito:
            'A proposta passa a Aprovada e as outras abertas deste imóvel são recusadas (só uma proposta aprovada por imóvel). A aprovação é conferida de novo na decisão.',
        },
        reason: note ?? 'Aprovação de proposta',
        requestedBy: by,
        openKey: `imovel_proposta:${proposalId}`,
      });
      return { requestId, recorded: false, today };
    }
    await repository.createEvents([
      {
        instrumentId,
        kind: 'proposta_etapa',
        proposalId,
        occurredOn: today,
        data: { etapa: to, nota: note },
        recordedBy: by,
      },
    ]);
    return { requestId: null, recorded: true, today };
  },

  async recuseProposal(proposalId: string, reason: string, by: string | null) {
    if (!by) throw unauthenticated();
    const instrumentId = await repository.proposalOwner(proposalId);
    if (!instrumentId) throw fail(404, 'PROPOSTA_NAO_ENCONTRADA', 'Proposta não encontrada.');
    const { today, proposals } = await context(instrumentId);
    const proposal = proposals.find((p) => p.id === proposalId);
    if (!proposal) throw fail(404, 'PROPOSTA_NAO_ENCONTRADA', 'Proposta não encontrada.');
    assertOk(checkRecuse(proposal, reason));
    await repository.createEvents([
      {
        instrumentId,
        kind: 'proposta_recusada',
        proposalId,
        occurredOn: today,
        data: { motivo: reason },
        recordedBy: by,
      },
    ]);
  },

  /**
   * Pede o registro da venda. A data e o preço que não se sabe ficam em branco; com proposta, o
   * preço padrão é o valor dela. A venda é um fato só depois da aprovação de outra pessoa.
   */
  async requestSale(instrumentId: string, input: SaleBody, by: string | null) {
    if (!by) throw unauthenticated();
    const { today, row, proposals, view } = await context(instrumentId);
    assertOk(
      checkSale(view, proposals, { proposalId: input.proposta_id, date: input.data }, today),
    );
    const proposal = proposals.find((p) => p.id === input.proposta_id) ?? null;
    const price = input.preco ?? proposal?.value ?? null;
    const buyer = input.comprador ?? proposal?.client ?? null;
    const requestId = await openApprovalRequest({
      kind: SALE_REQUEST,
      subjectType: 'imovel',
      subjectId: instrumentId,
      subjectLabel: `${row.name}: registrar a venda`,
      fundId: row.fundId,
      payload: {
        instrument_id: instrumentId,
        proposal_id: input.proposta_id,
        date: input.data,
        price,
        buyer,
        note: input.nota,
      },
      before: {
        itens: [
          { rotulo: 'Imóvel', valor: row.name },
          { rotulo: 'Data da venda', valor: br(input.data) },
          { rotulo: 'Preço', valor: brl(price) },
          { rotulo: 'Comprador', valor: buyer ?? 'não informado' },
          ...(proposal ? [{ rotulo: 'Proposta', valor: proposalLabel(proposal) }] : []),
          ...(input.nota ? [{ rotulo: 'Nota', valor: input.nota }] : []),
        ],
      },
      after: {
        efeito:
          'O imóvel passa a vendido. Data e preço que não constam ficam em branco, sem inventar. Dá para estornar a venda depois, com o segundo olho.',
      },
      reason: input.motivo,
      requestedBy: by,
      openKey: `imovel_venda:${instrumentId}`,
    });
    return { requestId };
  },

  async block(instrumentId: string, justification: string, by: string | null) {
    if (!by) throw unauthenticated();
    const { today, view } = await context(instrumentId);
    assertOk(checkBlock(view, justification));
    await repository.createEvents([
      {
        instrumentId,
        kind: 'bloqueio',
        occurredOn: today,
        data: { justificativa: justification },
        recordedBy: by,
      },
    ]);
  },

  /**
   * Define o status à mão: vale por cima dos fatos e da carteira, com a justificativa, e fica
   * valendo até ser estornado (voltar ao automático). Não apaga a locação, a venda nem as propostas.
   */
  async setStatus(instrumentId: string, input: StatusBody, by: string | null) {
    if (!by) throw unauthenticated();
    const { today, view } = await context(instrumentId);
    assertOk(checkSetStatus(view, input.estado, input.justificativa));
    const [id] = await repository.createEvents([
      {
        instrumentId,
        kind: 'estado_manual',
        occurredOn: today,
        data: { estado: input.estado, justificativa: input.justificativa },
        recordedBy: by,
      },
    ]);
    return { eventId: id };
  },

  async unblock(instrumentId: string, note: string | null, by: string | null) {
    if (!by) throw unauthenticated();
    const { today, view } = await context(instrumentId);
    assertOk(checkUnblock(view));
    await repository.createEvents([
      {
        instrumentId,
        kind: 'desbloqueio',
        occurredOn: today,
        data: { nota: note },
        recordedBy: by,
      },
    ]);
  },

  async addNote(
    instrumentId: string,
    input: { kind: NoteKind; text: string; date: string | null },
    by: string | null,
  ) {
    const { text: textValue, date, kind } = input;
    if (!by) throw unauthenticated();
    const name = await repository.propertyName(instrumentId);
    if (!name) throw notFound();
    const today = dayInSaoPaulo(new Date());
    if (date !== null && date > today) {
      throw fail(400, 'DATA_INVALIDA', 'A data da anotação não pode ser futura.');
    }
    await repository.createEvents([
      {
        instrumentId,
        kind: 'anotacao',
        occurredOn: date ?? today,
        data: { tipo: kind, texto: textValue },
        recordedBy: by,
      },
    ]);
  },

  /**
   * Lança uma despesa, um custo ou uma receita realizados. Vale na hora (é o registro do que já
   * aconteceu); corrigir é estornar e lançar de novo.
   */
  async addLedgerEntry(instrumentId: string, input: LedgerBody, by: string | null) {
    if (!by) throw unauthenticated();
    const name = await repository.propertyName(instrumentId);
    if (!name) throw notFound();
    const today = dayInSaoPaulo(new Date());
    assertOk(
      checkLedgerEntry(
        { date: input.data, kind: input.tipo, amount: input.valor, description: input.descricao },
        today,
      ),
      400,
    );
    const [id] = await repository.createEvents([
      {
        instrumentId,
        kind: 'lancamento',
        occurredOn: input.data,
        data: {
          tipo: input.tipo,
          categoria: input.categoria,
          descricao: input.descricao,
          valor: input.valor,
          nota: input.nota,
        },
        recordedBy: by,
      },
    ]);
    return { eventId: id };
  },

  /** Registra a locação em vigor: o imóvel passa a alugado. É um fato direto; corrigir é estornar. */
  async registerLease(instrumentId: string, input: LeaseBody, by: string | null) {
    if (!by) throw unauthenticated();
    const { today, view } = await context(instrumentId);
    assertOk(
      checkLease(
        view,
        { start: input.inicio, plannedEnd: input.fim_previsto, rent: input.aluguel },
        today,
      ),
    );
    const [id] = await repository.createEvents([
      {
        instrumentId,
        kind: 'locacao',
        occurredOn: input.inicio,
        data: {
          inquilino: input.inquilino,
          aluguel: input.aluguel,
          fim_previsto: input.fim_previsto,
          nota: input.nota,
        },
        recordedBy: by,
      },
    ]);
    return { eventId: id };
  },

  async endLease(instrumentId: string, input: EndLeaseBody, by: string | null) {
    if (!by) throw unauthenticated();
    const { today, view } = await context(instrumentId);
    assertOk(checkEndLease(view, input.data, today));
    const [id] = await repository.createEvents([
      {
        instrumentId,
        kind: 'fim_locacao',
        occurredOn: input.data,
        data: { nota: input.nota },
        recordedBy: by,
      },
    ]);
    return { eventId: id };
  },

  /** As premissas financeiras: valem por cima das anteriores, campo a campo. */
  async setPremises(instrumentId: string, input: PremisesBody, by: string | null) {
    if (!by) throw unauthenticated();
    const name = await repository.propertyName(instrumentId);
    if (!name) throw notFound();
    const today = dayInSaoPaulo(new Date());
    const { nota, ...fields } = input;
    assertOk(checkPremises(fields, today), 400);
    const [id] = await repository.createEvents([
      {
        instrumentId,
        kind: 'premissas',
        occurredOn: today,
        data: { ...fields, nota },
        recordedBy: by,
      },
    ]);
    return { eventId: id };
  },

  async addRecurring(instrumentId: string, input: RecurringBody, by: string | null) {
    if (!by) throw unauthenticated();
    const name = await repository.propertyName(instrumentId);
    if (!name) throw notFound();
    assertOk(
      checkRecurring({
        description: input.descricao,
        amount: input.valor,
        periodicity: input.periodicidade,
      }),
      400,
    );
    const [id] = await repository.createEvents([
      {
        instrumentId,
        kind: 'despesa_recorrente',
        occurredOn: dayInSaoPaulo(new Date()),
        data: {
          descricao: input.descricao,
          valor: input.valor,
          periodicidade: input.periodicidade,
          pago_pelo_fundo: input.pago_pelo_fundo,
        },
        recordedBy: by,
      },
    ]);
    return { eventId: id };
  },

  async addDebt(instrumentId: string, input: DebtBody, by: string | null) {
    if (!by) throw unauthenticated();
    const name = await repository.propertyName(instrumentId);
    if (!name) throw notFound();
    assertOk(
      checkDebt({ description: input.descricao, amount: input.valor, situation: input.situacao }),
      400,
    );
    const [id] = await repository.createEvents([
      {
        instrumentId,
        kind: 'debito',
        occurredOn: dayInSaoPaulo(new Date()),
        data: {
          descricao: input.descricao,
          valor: input.valor,
          situacao: input.situacao,
          vencimento: input.vencimento,
        },
        recordedBy: by,
      },
    ]);
    return { eventId: id };
  },

  async changeDebtSituation(
    instrumentId: string,
    debtId: string,
    situation: string,
    by: string | null,
  ) {
    if (!by) throw unauthenticated();
    const name = await repository.propertyName(instrumentId);
    if (!name) throw notFound();
    const events = await repository.eventsOf(instrumentId, new Date());
    assertOk(checkDebtSituation(deriveDebts(events), debtId, situation));
    const [id] = await repository.createEvents([
      {
        instrumentId,
        kind: 'debito_situacao',
        occurredOn: dayInSaoPaulo(new Date()),
        data: { debito_id: debtId, situacao: situation },
        recordedBy: by,
      },
    ]);
    return { eventId: id };
  },

  /** Um plano de parcelas de mesmo valor, de uma vez só: é um fato, e o estorno o desfaz inteiro. */
  async addInstallment(instrumentId: string, input: InstallmentBody, by: string | null) {
    if (!by) throw unauthenticated();
    const name = await repository.propertyName(instrumentId);
    if (!name) throw notFound();
    assertOk(
      checkInstallment({
        amount: input.valor,
        dueDate: input.vencimento,
        count: input.quantidade,
        periodicity: input.periodicidade,
      }),
      400,
    );
    const [id] = await repository.createEvents([
      {
        instrumentId,
        kind: 'parcela',
        occurredOn: input.vencimento,
        data: {
          valor: input.valor,
          quantidade: input.quantidade,
          periodicidade: input.periodicidade,
          descricao: input.descricao,
        },
        recordedBy: by,
      },
    ]);
    return { eventId: id };
  },

  async addLawsuit(instrumentId: string, input: LawsuitBody, by: string | null) {
    if (!by) throw unauthenticated();
    const name = await repository.propertyName(instrumentId);
    if (!name) throw notFound();
    const today = dayInSaoPaulo(new Date());
    assertOk(
      checkLawsuit(
        {
          kind: input.tipo,
          role: input.papel,
          status: input.situacao,
          description: input.descricao,
          claimValue: input.valor_da_causa,
          filedOn: input.distribuicao,
        },
        today,
      ),
      400,
    );
    const [id] = await repository.createEvents([
      {
        instrumentId,
        kind: 'demanda_judicial',
        occurredOn: input.distribuicao ?? today,
        data: {
          tipo: input.tipo,
          descricao: input.descricao,
          papel: input.papel,
          situacao: input.situacao,
          numero: input.numero,
          vara: input.vara,
          valor_da_causa: input.valor_da_causa,
        },
        recordedBy: by,
      },
    ]);
    return { eventId: id };
  },

  async changeLawsuitStatus(
    instrumentId: string,
    lawsuitId: string,
    status: string,
    by: string | null,
  ) {
    if (!by) throw unauthenticated();
    const name = await repository.propertyName(instrumentId);
    if (!name) throw notFound();
    const events = await repository.eventsOf(instrumentId, new Date());
    assertOk(checkLawsuitStatus(deriveLawsuits(events), lawsuitId, status));
    const [id] = await repository.createEvents([
      {
        instrumentId,
        kind: 'demanda_situacao',
        occurredOn: dayInSaoPaulo(new Date()),
        data: { demanda_id: lawsuitId, situacao: status },
        recordedBy: by,
      },
    ]);
    return { eventId: id };
  },
  /**
   * A venda passa pelo segundo olho; os demais fatos (bloqueio, desbloqueio, anotação, lançamento,
   * locação, premissas, despesa recorrente, débito e parcela) se estornam direto.
   */
  async reverse(eventId: string, reason: string, by: string | null) {
    if (!by) throw unauthenticated();
    const event = await repository.findEvent(eventId);
    if (!event) throw fail(404, 'FATO_NAO_ENCONTRADO', 'Fato não encontrado.');
    const all = await repository.eventsOf(event.instrumentId, new Date());
    assertOk(checkReverse(event, all));
    if (event.kind === 'venda') {
      const name = (await repository.propertyName(event.instrumentId)) ?? event.instrumentId;
      const requestId = await openApprovalRequest({
        kind: SALE_REVERSAL,
        subjectType: 'imovel',
        subjectId: event.instrumentId,
        subjectLabel: `${name}: estornar a venda`,
        fundId: null,
        payload: { event_id: eventId },
        before: {
          itens: [
            { rotulo: 'Imóvel', valor: name },
            { rotulo: 'Data da venda', valor: br(event.occurredOn) },
            {
              rotulo: 'Preço',
              valor: brl(typeof event.data.preco === 'number' ? event.data.preco : null),
            },
          ],
        },
        after: {
          efeito:
            'A venda é estornada: o fato continua no histórico como estornado, e o imóvel volta ao que a carteira e as propostas contam.',
        },
        reason,
        requestedBy: by,
        openKey: `imovel_estorno:${eventId}`,
      });
      return { requestId, recorded: false };
    }
    await repository.createEvents([
      {
        instrumentId: event.instrumentId,
        kind: 'estorno',
        reversesId: eventId,
        occurredOn: dayInSaoPaulo(new Date()),
        data: { motivo: reason },
        recordedBy: by,
      },
    ]);
    return { requestId: null, recorded: true };
  },
};

/* ---------------------------------- executores de aprovação ---------------------------------- */

const whereToSee = (request: { subjectId: string }) =>
  `/operacao/imoveis/estoque?imovel=${request.subjectId}`;

/** Aprovar a proposta: confere de novo, aprova e recusa as outras abertas (exclusividade). */
export const proposalApprovalExecutor: ApprovalExecutor = {
  kind: PROPOSAL_APPROVAL,
  label: 'Aprovação de proposta de imóvel',
  capability: 'gerir_imoveis',
  whereToSee,
  async execute(request) {
    const payload = request.payload as {
      instrument_id: string;
      proposal_id: string;
      note: string | null;
    };
    const { today, proposals, view } = await context(payload.instrument_id);
    const proposal = proposals.find((p) => p.id === payload.proposal_id);
    if (!proposal) throw fail(404, 'PROPOSTA_NAO_ENCONTRADA', 'Proposta não encontrada.');
    assertOk(checkAdvance(proposal, proposals, view, 'aprovada'));
    const others = proposalsToRecuse(proposals, proposal.id);
    const ids = await repository.createEvents([
      {
        instrumentId: payload.instrument_id,
        kind: 'proposta_etapa',
        proposalId: proposal.id,
        occurredOn: today,
        data: { etapa: 'aprovada', nota: payload.note },
        requestedBy: request.requestedBy,
        approvedBy: request.approvedBy,
        recordedBy: request.requestedBy,
      },
      ...others.map((id) => ({
        instrumentId: payload.instrument_id,
        kind: 'proposta_recusada' as const,
        proposalId: id,
        occurredOn: today,
        data: { motivo: 'Outra proposta foi aprovada para este imóvel.', automatica: true },
        requestedBy: request.requestedBy,
        approvedBy: request.approvedBy,
        recordedBy: request.requestedBy,
      })),
    ]);
    return { proposta_id: proposal.id, fatos: ids.length, recusadas: others.length };
  },
};

/** Registrar a venda: confere de novo e grava o fato (data e preço podem faltar). */
export const saleExecutor: ApprovalExecutor = {
  kind: SALE_REQUEST,
  label: 'Venda de imóvel',
  capability: 'gerir_imoveis',
  whereToSee,
  async execute(request) {
    const payload = request.payload as {
      instrument_id: string;
      proposal_id: string | null;
      date: string | null;
      price: number | null;
      buyer: string | null;
      note: string | null;
    };
    const { today, proposals, view } = await context(payload.instrument_id);
    assertOk(
      checkSale(view, proposals, { proposalId: payload.proposal_id, date: payload.date }, today),
    );
    const [id] = await repository.createEvents([
      {
        instrumentId: payload.instrument_id,
        kind: 'venda',
        occurredOn: payload.date,
        data: {
          proposta_id: payload.proposal_id,
          preco: payload.price,
          comprador: payload.buyer,
          nota: payload.note,
        },
        requestedBy: request.requestedBy,
        approvedBy: request.approvedBy,
        recordedBy: request.requestedBy,
      },
    ]);
    return { fato_id: id };
  },
};

/** Estornar a venda: confere de novo e grava o estorno. */
export const saleReversalExecutor: ApprovalExecutor = {
  kind: SALE_REVERSAL,
  label: 'Estorno de venda de imóvel',
  capability: 'gerir_imoveis',
  whereToSee,
  async execute(request) {
    const payload = request.payload as { event_id: string };
    const event = await repository.findEvent(payload.event_id);
    if (!event) throw fail(404, 'FATO_NAO_ENCONTRADO', 'Fato não encontrado.');
    const all = await repository.eventsOf(event.instrumentId, new Date());
    assertOk(checkReverse(event, all));
    const [id] = await repository.createEvents([
      {
        instrumentId: event.instrumentId,
        kind: 'estorno',
        reversesId: event.id,
        occurredOn: dayInSaoPaulo(new Date()),
        data: { motivo: request.reason },
        requestedBy: request.requestedBy,
        approvedBy: request.approvedBy,
        recordedBy: request.requestedBy,
      },
    ]);
    return { fato_id: id };
  },
};
