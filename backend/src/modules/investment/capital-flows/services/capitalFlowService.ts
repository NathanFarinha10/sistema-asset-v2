import { dayInSaoPaulo } from '@shared/domain/calendar';
import { AppError } from '@shared/errors';

import * as repository from '../repositories/capitalFlowRepository';
import {
  checkFlow,
  checkFlowDates,
  isFutureFlow,
  type FlowKind,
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
      note: string | null;
    },
    by: string | null,
    now = new Date(),
  ) {
    if (!by) throw unauthenticated();
    const fund = await requireFund(fundId);
    const cls = fund.classes.find((c) => c.id === input.classId);
    if (!cls) {
      throw new AppError('A classe não é deste fundo.', 422, { code: 'CLASSE_DE_OUTRO_FUNDO' });
    }
    const dates = checkFlowDates({
      kind: input.kind,
      requestDate: input.requestDate,
      settlementDate: input.date,
      today: dayInSaoPaulo(now),
    });
    if (!dates.ok) throw new AppError(dates.message, 422, { code: dates.code });
    if (cls.closedOn && input.date > cls.closedOn) {
      throw new AppError(`A classe foi encerrada em ${br(cls.closedOn)}.`, 422, {
        code: 'CLASSE_ENCERRADA',
      });
    }
    const check = checkFlow({
      condominium: fund.condominium,
      kind: input.kind,
      offering: input.offering,
    });
    if (!check.ok) throw new AppError(check.message, 422, { code: check.code });
    const id = await repository.createFlow({
      fundId,
      classId: input.classId,
      kind: input.kind,
      channel: check.channel,
      offering: check.offering,
      date: input.date,
      requestDate: input.requestDate,
      amount: input.amount,
      quotas: input.quotas,
      note: input.note,
      createdBy: by,
    });
    return { id };
  },

  async annul(id: string, reason: string, by: string | null, now = new Date()) {
    if (!by) throw unauthenticated();
    const flow = await repository.findFlow(id);
    if (!flow) {
      throw new AppError('Lançamento não encontrado.', 404, { code: 'LANCAMENTO_NAO_ENCONTRADO' });
    }
    if (flow.annulledAt) {
      throw new AppError('O lançamento já foi anulado.', 409, { code: 'LANCAMENTO_JA_ANULADO' });
    }
    await repository.annulFlow(id, reason, by, now);
    return { id, fundId: flow.fundId };
  },
};
