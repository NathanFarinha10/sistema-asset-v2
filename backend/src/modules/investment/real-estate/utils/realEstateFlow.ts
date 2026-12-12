/**
 * O ciclo comercial dos imóveis (pacote real-estate-assets, seções 1.2, 1.3 e 7). Função pura:
 * dos fatos registrados e do que a carteira conta, deriva a etapa de cada proposta e o estado
 * comercial do imóvel, e confere cada comando antes de ele virar fato.
 *
 * Decisões do usuário (23/11/2026):
 * - "Em carteira" é o imóvel disponível para venda: na última carteira, sem proposta em curso;
 * - data e preço de venda que não existirem ficam em branco, nunca inventados;
 * - o ciclo de aprovação é criado aqui: aprovar a proposta e registrar a venda passam pelo
 *   segundo olho (quem pede não aprova).
 *
 * O que muda em relação ao sistema anterior (pacote, seção 7): o `status` não é digitado; a
 * proposta tem histórico de etapas, autor, validade e exclusividade; recusar a última proposta
 * devolve o imóvel à venda sozinho (o estado deriva); nada se apaga, só se estorna.
 */

import {
  PROPOSAL_STAGES,
  type CommercialState,
  type ProposalStage,
  type ProposalStatus,
  type RealEstateEventKind,
  MANUAL_STATES,
  type ManualState,
  type SoldBy,
} from '../types/realEstate.types';

export const FLOW_VERSION = '1.0.0';

export interface StoredEvent {
  id: string;
  instrumentId: string;
  kind: RealEstateEventKind;
  proposalId: string | null;
  occurredOn: string | null;
  data: Record<string, unknown>;
  reversesId: string | null;
  recordedAt: string;
  recordedBy: string | null;
  requestedBy: string | null;
  approvedBy: string | null;
}

/** Os fatos que valem: sem os estornados e sem os próprios estornos. */
export function liveEvents(events: StoredEvent[]): StoredEvent[] {
  const reversed = new Set(events.flatMap((e) => (e.reversesId ? [e.reversesId] : [])));
  return events.filter((e) => e.kind !== 'estorno' && !reversed.has(e.id));
}

const text = (data: Record<string, unknown>, key: string): string | null => {
  const value = data[key];
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
};
const num = (data: Record<string, unknown>, key: string): number | null => {
  const value = data[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
};

export interface StageStep {
  stage: ProposalStatus;
  on: string;
  by: string | null;
  note: string | null;
}

export interface Proposal {
  id: string;
  instrumentId: string;
  client: string;
  broker: string | null;
  value: number;
  paymentMethod: string | null;
  down: number | null;
  installments: number | null;
  validUntil: string | null;
  note: string | null;
  stage: ProposalStatus;
  createdOn: string;
  history: StageStep[];
  recusedReason: string | null;
  /** Recebida ou em análise com a validade vencida: deixa de contar como negociação. */
  expired: boolean;
}

const OPEN: ProposalStatus[] = ['recebida', 'em_analise', 'aprovada', 'contrato_assinado'];
export const isOpen = (proposal: Pick<Proposal, 'stage' | 'expired'>): boolean =>
  OPEN.includes(proposal.stage) && !proposal.expired;

/** A etapa seguinte da sequência; a última e a recusada não têm. */
export function nextStage(stage: ProposalStatus): ProposalStage | null {
  if (stage === 'recusada') return null;
  const index = PROPOSAL_STAGES.indexOf(stage);
  return index >= 0 && index < PROPOSAL_STAGES.length - 1 ? PROPOSAL_STAGES[index + 1] : null;
}

/**
 * As propostas, cada uma dobrada dos seus fatos. A etapa é a do último fato; `vendida` vem do
 * fato de venda que aponta para ela.
 */
export function deriveProposals(events: StoredEvent[], today: string): Proposal[] {
  const live = liveEvents(events).sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));
  const proposals = new Map<string, Proposal>();
  const day = (e: StoredEvent) => e.occurredOn ?? e.recordedAt.slice(0, 10);

  for (const event of live) {
    const id =
      event.proposalId ?? (event.kind === 'venda' ? text(event.data, 'proposta_id') : null);
    if (!id) continue;
    if (event.kind === 'proposta_criada') {
      proposals.set(id, {
        id,
        instrumentId: event.instrumentId,
        client: text(event.data, 'cliente') ?? '—',
        broker: text(event.data, 'corretor'),
        value: num(event.data, 'valor') ?? 0,
        paymentMethod: text(event.data, 'forma_pagamento'),
        down: num(event.data, 'entrada'),
        installments: num(event.data, 'parcelas'),
        validUntil: text(event.data, 'validade'),
        note: text(event.data, 'nota'),
        stage: 'recebida',
        createdOn: day(event),
        history: [{ stage: 'recebida', on: day(event), by: event.recordedBy, note: null }],
        recusedReason: null,
        expired: false,
      });
      continue;
    }
    const proposal = proposals.get(id);
    if (!proposal) continue;
    if (event.kind === 'proposta_etapa') {
      const stage = text(event.data, 'etapa') as ProposalStage | null;
      if (stage && PROPOSAL_STAGES.includes(stage)) {
        proposal.stage = stage;
        proposal.history.push({
          stage,
          on: day(event),
          by: event.recordedBy,
          note: text(event.data, 'nota'),
        });
      }
    } else if (event.kind === 'proposta_recusada') {
      proposal.stage = 'recusada';
      proposal.recusedReason = text(event.data, 'motivo');
      proposal.history.push({
        stage: 'recusada',
        on: day(event),
        by: event.recordedBy,
        note: proposal.recusedReason,
      });
    } else if (event.kind === 'venda') {
      proposal.stage = 'vendida';
      proposal.history.push({ stage: 'vendida', on: day(event), by: event.recordedBy, note: null });
    }
  }

  return [...proposals.values()].map((p) => ({
    ...p,
    expired:
      p.validUntil !== null &&
      p.validUntil < today &&
      (p.stage === 'recebida' || p.stage === 'em_analise'),
  }));
}

export interface Sale {
  eventId: string;
  date: string | null;
  price: number | null;
  buyer: string | null;
  proposalId: string | null;
}

/** A locação em vigor: do fato de locação até o fim da locação. */
export interface Lease {
  eventId: string;
  tenant: string | null;
  /** Aluguel mensal combinado. */
  rent: number | null;
  start: string | null;
  /** O fim previsto do contrato (o encerramento de fato é o fato `fim_locacao`). */
  plannedEnd: string | null;
  note: string | null;
}

/** O status definido à mão: vale por cima do que os fatos e a carteira dão, até ser estornado. */
export interface ManualStatus {
  eventId: string;
  state: ManualState;
  justification: string;
  date: string | null;
}

export interface CommercialView {
  state: CommercialState;
  /** O status definido à mão que está valendo, se houver. */
  manual: ManualStatus | null;
  sale: Sale | null;
  /** O que faz o imóvel contar como vendido: o fato registrado ou a saída da carteira. */
  soldBy: SoldBy | null;
  lease: Lease | null;
  blockedReason: string | null;
  openProposals: number;
}

/**
 * O estado comercial do imóvel. A ordem de força: vendido (pelo fato de venda), bloqueado, em
 * negociação (há proposta em curso), alugado (há locação em vigor) e, sem nada disso, o que a
 * carteira conta: disponível (na última carteira), vendido (saiu da carteira) ou sem carteira.
 */
export function deriveCommercialState(
  events: StoredEvent[],
  proposals: Proposal[],
  carteira: 'na_carteira' | 'fora_da_carteira' | 'nunca_em_carteira',
): CommercialView {
  const live = liveEvents(events).sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));
  const saleEvent = [...live].reverse().find((e) => e.kind === 'venda') ?? null;
  const sale: Sale | null = saleEvent
    ? {
        eventId: saleEvent.id,
        date: saleEvent.occurredOn,
        price: num(saleEvent.data, 'preco'),
        buyer: text(saleEvent.data, 'comprador'),
        proposalId: text(saleEvent.data, 'proposta_id'),
      }
    : null;
  const lastBlock = [...live]
    .reverse()
    .find((e) => e.kind === 'bloqueio' || e.kind === 'desbloqueio');
  const blocked = lastBlock?.kind === 'bloqueio';
  const openProposals = proposals.filter(isOpen).length;
  const lastLease = [...live]
    .reverse()
    .find((e) => e.kind === 'locacao' || e.kind === 'fim_locacao');
  const lease: Lease | null =
    lastLease?.kind === 'locacao'
      ? {
          eventId: lastLease.id,
          tenant: text(lastLease.data, 'inquilino'),
          rent: num(lastLease.data, 'aluguel'),
          start: lastLease.occurredOn,
          plannedEnd: text(lastLease.data, 'fim_previsto'),
          note: text(lastLease.data, 'nota'),
        }
      : null;

  const lastManual = [...live].reverse().find((e) => e.kind === 'estado_manual') ?? null;
  const manualState = lastManual ? text(lastManual.data, 'estado') : null;
  const manual: ManualStatus | null =
    lastManual && manualState && MANUAL_STATES.includes(manualState as ManualState)
      ? {
          eventId: lastManual.id,
          state: manualState as ManualState,
          justification: text(lastManual.data, 'justificativa') ?? '',
          date: lastManual.occurredOn,
        }
      : null;

  let state: CommercialState;
  let soldBy: SoldBy | null = null;
  if (sale) {
    state = 'vendido';
    soldBy = 'venda_registrada';
  } else if (blocked) state = 'bloqueado';
  else if (openProposals > 0) state = 'em_negociacao';
  else if (lease) state = 'alugado';
  else if (carteira === 'na_carteira') state = 'disponivel';
  else if (carteira === 'fora_da_carteira') {
    state = 'vendido';
    soldBy = 'saida_da_carteira';
  } else state = 'sem_carteira';

  if (manual) {
    state = manual.state;
    if (state !== 'vendido') soldBy = null;
  }

  return {
    state,
    manual,
    soldBy,
    lease,
    sale,
    blockedReason: blocked && lastBlock ? text(lastBlock.data, 'justificativa') : null,
    openProposals,
  };
}

/* ------------------------------------- comandos ------------------------------------- */

export type Check = { ok: true } | { ok: false; code: string; message: string };
const ok: Check = { ok: true };
const refuse = (code: string, message: string): Check => ({ ok: false, code, message });

const isoDay = /^\d{4}-\d{2}-\d{2}$/;

export function checkCreateProposal(
  view: Pick<CommercialView, 'state'>,
  input: { client: string; value: number; validUntil: string | null },
  today: string,
): Check {
  if (view.state === 'vendido') return refuse('IMOVEL_VENDIDO', 'O imóvel já foi vendido.');
  if (view.state === 'bloqueado') return refuse('IMOVEL_BLOQUEADO', 'O imóvel está bloqueado.');
  if (input.client.trim() === '') return refuse('CLIENTE_OBRIGATORIO', 'Informe o cliente.');
  if (!(input.value > 0))
    return refuse('VALOR_INVALIDO', 'O valor da proposta tem de ser maior que zero.');
  if (input.validUntil !== null && (!isoDay.test(input.validUntil) || input.validUntil < today)) {
    return refuse('VALIDADE_INVALIDA', 'A validade tem de ser hoje ou depois.');
  }
  return ok;
}

/** Avançar uma etapa por vez; a venda se registra à parte; só uma proposta aprovada por imóvel. */
export function checkAdvance(
  proposal: Proposal,
  others: Proposal[],
  view: Pick<CommercialView, 'state'>,
  to: ProposalStage,
): Check {
  if (view.state === 'vendido') return refuse('IMOVEL_VENDIDO', 'O imóvel já foi vendido.');
  if (view.state === 'bloqueado') return refuse('IMOVEL_BLOQUEADO', 'O imóvel está bloqueado.');
  if (proposal.stage === 'recusada' || proposal.stage === 'vendida') {
    return refuse('PROPOSTA_ENCERRADA', 'A proposta já está encerrada.');
  }
  if (proposal.expired) return refuse('PROPOSTA_VENCIDA', 'A validade da proposta venceu.');
  if (to === 'vendida') {
    return refuse('VENDA_A_PARTE', 'A venda se registra em "Registrar venda", com o segundo olho.');
  }
  if (nextStage(proposal.stage) !== to) {
    return refuse('ETAPA_FORA_DE_ORDEM', 'A proposta avança uma etapa por vez.');
  }
  if (
    to === 'aprovada' &&
    others.some(
      (p) => p.id !== proposal.id && (p.stage === 'aprovada' || p.stage === 'contrato_assinado'),
    )
  ) {
    return refuse('JA_HA_APROVADA', 'Já há outra proposta aprovada para este imóvel.');
  }
  return ok;
}

/** As propostas abertas que a aprovação desta recusa sozinha (exclusividade). */
export function proposalsToRecuse(proposals: Proposal[], approvedId: string): string[] {
  return proposals
    .filter((p) => p.id !== approvedId && (p.stage === 'recebida' || p.stage === 'em_analise'))
    .map((p) => p.id);
}

export function checkRecuse(proposal: Proposal, reason: string): Check {
  if (proposal.stage === 'recusada' || proposal.stage === 'vendida') {
    return refuse('PROPOSTA_ENCERRADA', 'A proposta já está encerrada.');
  }
  if (reason.trim() === '')
    return refuse('MOTIVO_OBRIGATORIO', 'Diga por que a proposta foi recusada.');
  return ok;
}

/**
 * A venda: de uma proposta aprovada ou com contrato assinado, ou histórica, sem proposta. A data e
 * o preço são opcionais: o que não se sabe fica em branco.
 */
export function checkSale(
  view: Pick<CommercialView, 'state' | 'sale'>,
  proposals: Proposal[],
  input: { proposalId: string | null; date: string | null },
  today: string,
): Check {
  // Quem saiu da carteira já conta como vendido, mas a venda ainda não tem data, preço nem
  // comprador: registrá-la completa o fato. Só a venda já registrada fecha a porta.
  if (view.sale) return refuse('IMOVEL_VENDIDO', 'O imóvel já está como vendido.');
  if (view.state === 'bloqueado') return refuse('IMOVEL_BLOQUEADO', 'O imóvel está bloqueado.');
  if (input.date !== null && (!isoDay.test(input.date) || input.date > today)) {
    return refuse('DATA_INVALIDA', 'A data da venda não pode ser futura.');
  }
  if (input.proposalId !== null) {
    const proposal = proposals.find((p) => p.id === input.proposalId);
    if (!proposal)
      return refuse('PROPOSTA_NAO_ENCONTRADA', 'Proposta não encontrada neste imóvel.');
    if (proposal.stage !== 'aprovada' && proposal.stage !== 'contrato_assinado') {
      return refuse(
        'PROPOSTA_NAO_APROVADA',
        'Só uma proposta aprovada ou com contrato assinado vira venda.',
      );
    }
  }
  return ok;
}

export function checkBlock(view: Pick<CommercialView, 'state'>, justification: string): Check {
  if (view.state === 'vendido') return refuse('IMOVEL_VENDIDO', 'O imóvel já foi vendido.');
  if (view.state === 'bloqueado') return refuse('JA_BLOQUEADO', 'O imóvel já está bloqueado.');
  if (justification.trim() === '')
    return refuse('JUSTIFICATIVA_OBRIGATORIA', 'Diga por que o imóvel é bloqueado.');
  return ok;
}

/** A locação começa num imóvel que está à venda ou em negociação; vendido e bloqueado não alugam. */
export function checkLease(
  view: Pick<CommercialView, 'state' | 'lease'>,
  input: { start: string; plannedEnd: string | null; rent: number | null },
  today: string,
): Check {
  if (view.state === 'vendido') return refuse('IMOVEL_VENDIDO', 'O imóvel já foi vendido.');
  if (view.state === 'bloqueado') return refuse('IMOVEL_BLOQUEADO', 'O imóvel está bloqueado.');
  if (view.lease) return refuse('JA_ALUGADO', 'O imóvel já está alugado.');
  if (!isoDay.test(input.start) || input.start > today) {
    return refuse('DATA_INVALIDA', 'O início da locação não pode ser futuro.');
  }
  if (
    input.plannedEnd !== null &&
    (!isoDay.test(input.plannedEnd) || input.plannedEnd < input.start)
  ) {
    return refuse('FIM_INVALIDO', 'O fim previsto não pode ser antes do início.');
  }
  if (input.rent !== null && !(input.rent >= 0)) {
    return refuse('VALOR_INVALIDO', 'O aluguel não pode ser negativo.');
  }
  return ok;
}

export function checkEndLease(
  view: Pick<CommercialView, 'state' | 'lease'>,
  date: string,
  today: string,
): Check {
  if (!view.lease) return refuse('NAO_ALUGADO', 'O imóvel não tem locação em vigor.');
  if (!isoDay.test(date) || date > today) {
    return refuse('DATA_INVALIDA', 'O fim da locação não pode ser futuro.');
  }
  if (view.lease.start !== null && date < view.lease.start) {
    return refuse('DATA_INVALIDA', 'O fim da locação não pode ser antes do início.');
  }
  return ok;
}

/**
 * Definir o status à mão: um dos quatro status que se escolhem, com a justificativa, e diferente do
 * que já vale. O fato não apaga nada (a locação, a venda e as propostas seguem como estão); voltar
 * ao automático é estornar este fato.
 */
export function checkSetStatus(
  view: Pick<CommercialView, 'state'>,
  state: string,
  justification: string,
): Check {
  if (!MANUAL_STATES.includes(state as ManualState)) {
    return refuse(
      'STATUS_INVALIDO',
      'Escolha disponível, em negociação, alugado ou vendido. Para bloquear, use Bloquear.',
    );
  }
  if (justification.trim() === '') {
    return refuse('JUSTIFICATIVA_OBRIGATORIA', 'Diga por que o status é definido à mão.');
  }
  if (view.state === state) return refuse('SEM_MUDANCA', 'O imóvel já está nesse status.');
  return ok;
}

export function checkUnblock(view: Pick<CommercialView, 'state'>): Check {
  return view.state === 'bloqueado' ? ok : refuse('NAO_BLOQUEADO', 'O imóvel não está bloqueado.');
}

/** O que se estorna: tudo o que a pessoa registra à mão; a proposta se corrige recusando. */
export const REVERSIBLE_KINDS = [
  'venda',
  'bloqueio',
  'desbloqueio',
  'anotacao',
  'lancamento',
  'locacao',
  'fim_locacao',
  'parcela',
  'premissas',
  'despesa_recorrente',
  'debito',
  'debito_situacao',
  'demanda_judicial',
  'demanda_situacao',
  'estado_manual',
];

export function checkReverse(event: StoredEvent, all: StoredEvent[]): Check {
  if (!REVERSIBLE_KINDS.includes(event.kind)) {
    return refuse('NAO_ESTORNAVEL', 'Este fato não se estorna: corrija a proposta recusando-a.');
  }
  if (all.some((e) => e.reversesId === event.id)) {
    return refuse('JA_ESTORNADO', 'O fato já foi estornado.');
  }
  return ok;
}
