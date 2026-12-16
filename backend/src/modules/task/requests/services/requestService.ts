import { assertFundsInScope } from '@shared/database/managerScope';
import { isValidArea } from '@shared/domain/areas';
import { addBusinessDays, dayInSaoPaulo } from '@shared/domain/calendar';
import type { ManagerScope } from '@shared/domain/managerScope';
import { AppError } from '@shared/errors';

import * as repository from '../repositories/requestRepository';
import {
  applyRequestAction,
  REQUEST_CHANNEL_LABELS,
  REQUESTER_KIND_LABELS,
  type RequestAction,
  type RequestChannel,
  type RequesterKind,
} from '../utils/requestRules';

/** Prazo da tarefa quando a solicitação não trouxe um: cinco dias úteis. */
const DEFAULT_TASK_DAYS = 5;

export const REQUEST_VIEWS = ['abertas', 'encerradas', 'todas'] as const;
export type RequestView = (typeof REQUEST_VIEWS)[number];

const STATUSES_OF: Record<RequestView, string[]> = {
  abertas: ['nova', 'triada', 'em_atendimento'],
  encerradas: ['atendida', 'recusada'],
  todas: ['nova', 'triada', 'em_atendimento', 'atendida', 'recusada'],
};

const iso = (date: Date) => date.toISOString().slice(0, 10);

/**
 * Carrega a solicitação e confere o escopo por gestora: a que cita fundo segue a gestora do fundo; a
 * que não cita é de todos os que gerem solicitações (a triagem precisa vê-la antes de existir
 * tarefa). Inexistente é 404; fora do escopo é 403 (`FORA_DA_GESTORA`).
 */
async function loadOrFail(id: string, scope: ManagerScope) {
  const request = await repository.find(id);
  if (!request) {
    throw new AppError('Solicitação não encontrada.', 404, { code: 'NAO_ENCONTRADO' });
  }
  await assertFundsInScope(scope, request.fundId ? [request.fundId] : []);
  return request;
}

function transitionOrFail(request: Awaited<ReturnType<typeof loadOrFail>>, action: RequestAction) {
  const t = applyRequestAction(request, action);
  if (!t.ok) {
    throw new AppError(t.message, t.code === 'SOLICITACAO_FECHADA' ? 409 : 400, { code: t.code });
  }
  return t.status;
}

export const requestService = {
  funds: (scope: ManagerScope) => repository.funds(scope),

  async list(view: RequestView, scope: ManagerScope) {
    const rows = await repository.list(STATUSES_OF[view], scope);
    const [funds, items, people] = await Promise.all([
      repository.fundNames(rows.map((r) => r.fundId)),
      repository.itemsOf(rows.map((r) => r.queueItemId)),
      repository.userNames(rows.flatMap((r) => [r.createdBy, r.closedBy])),
    ]);
    return { rows, funds, items, people, today: dayInSaoPaulo(new Date()) };
  },

  async create(
    input: {
      title: string;
      description: string | null;
      requesterKind: RequesterKind;
      requesterName: string | null;
      channel: RequestChannel;
      fundId: string | null;
      receivedOn: string | null;
      dueDate: string | null;
    },
    by: string | null,
    scope: ManagerScope,
    now = new Date(),
  ) {
    // Citar um fundo de fora da gestora da pessoa é recusado; sem fundo, a solicitação é de quem a registra.
    await assertFundsInScope(scope, input.fundId ? [input.fundId] : []);
    if (input.fundId && !(await repository.fundExists(input.fundId))) {
      throw new AppError('Fundo não encontrado.', 404, { code: 'NAO_ENCONTRADO' });
    }
    const today = dayInSaoPaulo(now);
    const receivedOn = input.receivedOn ?? today;
    if (receivedOn > today) {
      throw new AppError('A data de recebimento não pode ser futura.', 400, {
        code: 'DATA_FUTURA',
      });
    }
    if (input.dueDate && input.dueDate < receivedOn) {
      throw new AppError('O prazo é anterior ao recebimento.', 400, { code: 'PRAZO_INVALIDO' });
    }
    // Pedido interno sem nome: quem pede é quem está registrando.
    const internalName =
      input.requesterKind === 'interno' && by ? await repository.userName(by) : null;
    const requesterName = input.requesterName ?? internalName;
    if (!requesterName) {
      throw new AppError('Diga quem pediu.', 400, { code: 'SOLICITANTE_OBRIGATORIO' });
    }
    return repository.create({
      title: input.title,
      description: input.description,
      requesterKind: input.requesterKind,
      requesterName,
      requesterUserId: input.requesterKind === 'interno' && !input.requesterName ? by : null,
      channel: input.channel,
      fundId: input.fundId,
      receivedOn: new Date(`${receivedOn}T00:00:00Z`),
      dueDate: input.dueDate ? new Date(`${input.dueDate}T00:00:00Z`) : null,
      createdBy: by,
    });
  },

  async triage(
    id: string,
    areaSlug: string,
    dueDate: string | null | undefined,
    scope: ManagerScope,
  ) {
    if (!isValidArea(areaSlug)) {
      throw new AppError('Área inválida.', 400, { code: 'AREA_INVALIDA' });
    }
    const request = await loadOrFail(id, scope);
    transitionOrFail(request, { type: 'triar', areaSlug });
    await repository.triage(id, areaSlug, dueDate);
  },

  /** Abre a tarefa na fila da área da triagem; com `assigneeId`, já entregue a uma pessoa. */
  async convert(
    id: string,
    assigneeId: string | null,
    by: string | null,
    scope: ManagerScope,
    now = new Date(),
  ) {
    const request = await loadOrFail(id, scope);
    transitionOrFail(request, { type: 'converter' });
    const areaSlug = request.areaSlug as string;
    if (assigneeId && !(await repository.userName(assigneeId))) {
      throw new AppError('A pessoa escolhida não está no cadastro de usuários.', 400, {
        code: 'PESSOA_INVALIDA',
      });
    }
    const today = dayInSaoPaulo(now);
    const kind = REQUESTER_KIND_LABELS[request.requesterKind as RequesterKind];
    const channel = REQUEST_CHANNEL_LABELS[request.channel as RequestChannel];
    return repository.convert(
      id,
      {
        origin: repository.QUEUE_ORIGIN,
        kind: 'solicitacao',
        title: request.title,
        description: [
          request.description,
          `Pedido de ${request.requesterName} (${kind ?? request.requesterKind}), por ${(channel ?? request.channel).toLowerCase()}, em ${iso(request.receivedOn).split('-').reverse().join('/')}. Ao terminar, encerre a solicitação com a resposta, em Atividades › Solicitações.`,
        ]
          .filter(Boolean)
          .join('\n\n'),
        areaSlug,
        priority: 'MEDIUM',
        dueDate: request.dueDate ? iso(request.dueDate) : addBusinessDays(today, DEFAULT_TASK_DAYS),
        subjectType: 'solicitacao',
        subjectId: id,
        subjectLabel: `${request.title} — ${request.requesterName}`,
        fundId: request.fundId,
        details: { solicitante: request.requesterName, canal: request.channel },
        sourceRef: { solicitacao_id: id },
        dedupeKey: `solicitacao:${id}`,
      },
      assigneeId,
      by,
      now,
    );
  },

  async close(
    id: string,
    outcome: 'atendida' | 'recusada',
    note: string | null,
    by: string | null,
    scope: ManagerScope,
    now = new Date(),
  ) {
    const request = await loadOrFail(id, scope);
    transitionOrFail(request, { type: 'encerrar', outcome, note });
    await repository.close({ id, status: outcome, note: note as string, by, now });
  },
};
