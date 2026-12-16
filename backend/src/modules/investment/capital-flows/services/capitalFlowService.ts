import { assertFundsInScope } from '@shared/database/managerScope';
import { dayInSaoPaulo } from '@shared/domain/calendar';
import type { ManagerScope } from '@shared/domain/managerScope';
import { AppError } from '@shared/errors';

import * as repository from '../repositories/capitalFlowRepository';
import {
  applyFlowEdit,
  checkFlow,
  checkFlowDates,
  isFutureFlow,
  type FlowKind,
  type FlowPatch,
} from '@shared/domain/capitalFlows';

/**
 * A captação registrada de um fundo (aba Carteira › Movimentações). O condomínio do Cadastro decide
 * o que se lança: o fundo fechado capta só em oferta nova; o aberto, em aplicação e resgate. Nada
 * se apaga: o erro se anula, com motivo. A captação do dashboard lê estes lançamentos e nada mais.
 */

const br = (iso: string) => iso.split('-').reverse().join('/');
const unauthenticated = () => new AppError('Não autenticado', 401, { code: 'UNAUTHENTICATED' });

async function requireFund(fundId: string) {
  const fund = await repository.fundInfo(fundId);
  if (!fund) throw new AppError('Fundo não encontrado.', 404, { code: 'FUNDO_NAO_ENCONTRADO' });
  return fund;
}

/** As conferências de um lançamento (as mesmas para lançar e para corrigir): devolve o canal e a oferta. */
function validateFlow(
  fund: repository.FundInfo,
  input: {
    classId: string;
    kind: FlowKind;
    /** A data de liquidação. */
    date: string;
    requestDate: string | null;
    offering: string | null;
  },
  now: Date,
) {
  const cls = fund.classes.find((c) => c.id === input.classId);
  if (!cls) {
    throw new AppError('A subclasse não é deste fundo.', 422, { code: 'CLASSE_DE_OUTRO_FUNDO' });
  }
  const dates = checkFlowDates({
    kind: input.kind,
    requestDate: input.requestDate,
    settlementDate: input.date,
    today: dayInSaoPaulo(now),
  });
  if (!dates.ok) throw new AppError(dates.message, 422, { code: dates.code });
  if (cls.closedOn && input.date > cls.closedOn) {
    throw new AppError(`A subclasse foi encerrada em ${br(cls.closedOn)}.`, 422, {
      code: 'CLASSE_ENCERRADA',
    });
  }
  const check = checkFlow({
    condominium: fund.condominium,
    kind: input.kind,
    offering: input.offering,
  });
  if (!check.ok) throw new AppError(check.message, 422, { code: check.code });
  return check;
}
export const capitalFlowService = {
  /**
   * O fundo, o que ele aceita lançar e os lançamentos (vigentes e anulados). Cada lançamento diz se
   * ainda está a liquidar (`future`): a data de liquidação é depois de hoje.
   */
  async overview(fundId: string, now = new Date()) {
    const fund = await requireFund(fundId);
    const names = new Map(fund.classes.map((c) => [c.id, c.name]));
    const today = dayInSaoPaulo(now);
    const flows = await repository.flowsOfFund(fundId, names);
    return {
      fund,
      flows: flows.map((flow) => ({ ...flow, future: isFutureFlow(flow.date, today) })),
    };
  },

  async register(
    fundId: string,
    input: {
      classId: string;
      kind: FlowKind;
      /** A data de liquidação. */
      date: string;
      requestDate: string | null;
      amount: number;
      quotas: number | null;
      offering: string | null;
      label: string | null;
      note: string | null;
    },
    by: string | null,
    now = new Date(),
  ) {
    if (!by) throw unauthenticated();
    const fund = await requireFund(fundId);
    const check = validateFlow(fund, input, now);
    const id = await repository.createFlow({
      fundId,
      classId: input.classId,
      kind: input.kind,
      channel: check.channel,
      offering: check.offering,
      label: input.label,
      date: input.date,
      requestDate: input.requestDate,
      amount: input.amount,
      quotas: input.quotas,
      note: input.note,
      createdBy: by,
    });
    return { id };
  },

  /**
   * Corrige um lançamento (merge parcial: o que não vem fica, `null` limpa). Nada se apaga: grava
   * o lançamento certo, ligado ao que ele substitui, e anula o antigo com o motivo.
   */
  async correct(
    scope: ManagerScope,
    id: string,
    patch: FlowPatch,
    reason: string,
    by: string | null,
    now = new Date(),
  ) {
    if (!by) throw unauthenticated();
    const flow = await repository.findFlow(id);
    if (!flow) {
      throw new AppError('Lançamento não encontrado.', 404, { code: 'LANCAMENTO_NAO_ENCONTRADO' });
    }
    // O lançamento é do fundo dele: fora da gestora da pessoa, 403 `FORA_DA_GESTORA`.
    await assertFundsInScope(scope, [flow.fundId]);
    if (flow.annulledAt) {
      throw new AppError(
        'O lançamento já foi excluído ou corrigido: corrija o que está em vigor.',
        409,
        { code: 'LANCAMENTO_JA_ANULADO' },
      );
    }
    const { next, changed } = applyFlowEdit(flow.fields, patch);
    if (changed.length === 0) {
      throw new AppError('Nada mudou: altere pelo menos um campo.', 422, { code: 'SEM_MUDANCA' });
    }
    const fund = await requireFund(flow.fundId);
    const check = validateFlow(
      fund,
      {
        classId: next.classId,
        kind: flow.kind as FlowKind,
        date: next.date,
        requestDate: next.requestDate,
        offering: next.offering,
      },
      now,
    );
    const newId = await repository.correctFlow({
      id,
      create: {
        fundId: flow.fundId,
        classId: next.classId,
        kind: flow.kind,
        channel: check.channel,
        offering: check.offering,
        label: next.label,
        date: next.date,
        requestDate: next.requestDate,
        amount: next.amount,
        quotas: next.quotas,
        note: next.note,
        createdBy: by,
      },
      reason: `Corrigido: ${reason}`,
      by,
      now,
    });
    return { id: newId, replacedId: id, fundId: flow.fundId, changed };
  },

  async annul(
    scope: ManagerScope,
    id: string,
    reason: string,
    by: string | null,
    now = new Date(),
  ) {
    if (!by) throw unauthenticated();
    const flow = await repository.findFlow(id);
    if (!flow) {
      throw new AppError('Lançamento não encontrado.', 404, { code: 'LANCAMENTO_NAO_ENCONTRADO' });
    }
    // O lançamento é do fundo dele: fora da gestora da pessoa, 403 `FORA_DA_GESTORA`.
    await assertFundsInScope(scope, [flow.fundId]);
    if (flow.annulledAt) {
      throw new AppError('O lançamento já foi anulado.', 409, { code: 'LANCAMENTO_JA_ANULADO' });
    }
    await repository.annulFlow(id, reason, by, now);
    return { id, fundId: flow.fundId };
  },
};
