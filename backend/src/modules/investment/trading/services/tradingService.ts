import type { Prisma } from '@prisma/client';

import { assertFundsInScope, fundIdsInScope } from '@shared/database/managerScope';
import type { WorkItemDraft } from '@shared/database/workQueue';
import { dayInSaoPaulo } from '@shared/domain/calendar';
import { filterByFund, type ManagerScope } from '@shared/domain/managerScope';
import { AppError } from '@shared/errors';

import * as committees from '../repositories/committeeRepository';
import * as repository from '../repositories/tradingRepository';
import {
  SIDE_LABELS,
  type OperationStatus,
  type QueuedStage,
  type Result,
  type Segment,
  type Side,
  type Stage,
  type StageRecord,
} from '../types/trading.types';
import { toPretradePositions } from '../utils/basePortfolio';
import { committeeItemProblem } from '../utils/committee';
import {
  nextStage,
  operationSituation,
  pretradeResult,
  segregationProblem,
  shareOfNetAssets,
  stageProblem,
  stageTask,
  statusAfter,
  taskOutcome,
} from '../utils/pipeline';
import { freezeSimulation, SIMULATOR_ENGINE_VERSION } from '../utils/simulator';

import { runOn } from './simulatorService';

/**
 * A esteira de operações (pacote esteira-e-comite): abrir, registrar cada etapa, cancelar.
 * As regras moram nos motores puros; aqui se lê, confere e grava numa transação só.
 */

const iso = (date: Date): string => date.toISOString().slice(0, 10);
const num = (value: { toString(): string } | null | undefined): number | null =>
  value === null || value === undefined ? null : Number(value.toString());

const notFound = () =>
  new AppError('Operação não encontrada.', 404, { code: 'OPERACAO_NAO_ENCONTRADA' });

export const toStageRecords = (events: repository.OperationRow['events']): StageRecord[] =>
  events
    .filter((e) => e.kind !== 'cancelamento')
    .map((e) => ({
      id: e.id,
      stage: e.kind as Stage,
      result: (e.result ?? 'positivo') as Result,
      note: e.note,
      approvedOn: e.approvedOn ? iso(e.approvedOn) : null,
      committeeItemId: e.committeeItemId,
      recordedBy: e.recordedBy,
      recordedAt: e.recordedAt.toISOString(),
    }));

const label = (op: { side: string; assetLabel: string }, fundName: string) =>
  `${SIDE_LABELS[op.side as Side]} ${op.assetLabel} — ${fundName}`;

function workItem(
  op: {
    id: string;
    side: Side;
    assetLabel: string;
    amount: number;
    fundId: string;
    requiresCommittee: boolean;
  },
  fundName: string,
  stage: QueuedStage,
  today: string,
): WorkItemDraft {
  const task = stageTask(
    { side: op.side, assetLabel: op.assetLabel, fundName, amount: op.amount },
    stage,
    today,
    op.requiresCommittee,
  );
  return {
    origin: repository.QUEUE_ORIGIN,
    kind: stage,
    title: task.title,
    description: task.description,
    areaSlug: task.area,
    priority: task.priority,
    dueDate: task.dueDate,
    subjectType: 'operacao',
    subjectId: op.id,
    subjectLabel: label(op, fundName),
    fundId: op.fundId,
    details: { etapa: stage, valor: op.amount, exige_comite: op.requiresCommittee },
    sourceRef: { operacao_id: op.id },
    dedupeKey: `esteira:${op.id}:${stage}`,
  };
}

export interface NewOperationInput {
  classId: string;
  instrumentId: string | null;
  side: Side;
  segment: Segment;
  /** Quem solicita decide se a operação vai ao comitê (15/12/2026: não há alçada). */
  requestCommittee: boolean;
  assetLabel: string;
  issuerLabel: string | null;
  indexer: string | null;
  amount: number;
  quantity: number | null;
  unitPrice: number | null;
  rate: number | null;
  maturity: string | null;
  thesis: string;
}

export interface StageInput {
  result: Result;
  note: string | null;
  committeeItemId?: string | null;
  orderDate?: string;
  orderQuantity?: number | null;
  orderPrice?: number | null;
  counterparty?: string | null;
  boletaIds?: string[];
}

export const tradingService = {
  /** As subclasses para escolher: só as dos fundos que o escopo alcança (sem escopo: todas). */
  async classes(scope?: ManagerScope) {
    const rows = await repository.classOptions();
    const allowed = scope ? await fundIdsInScope(scope) : null;
    return filterByFund(rows, allowed, (row) => row.fundId);
  },

  /** O que a solicitação vai congelar: data-base, PL e o peso da operação no PL. */
  async preview(classId: string, amount: number | null, now: Date, scope?: ManagerScope) {
    const info = await repository.classInfo(classId);
    if (!info)
      throw new AppError('Subclasse não encontrada.', 404, { code: 'CLASSE_NAO_ENCONTRADA' });
    if (scope) await assertFundsInScope(scope, [info.fundId]);
    const today = dayInSaoPaulo(now);
    const base = await repository.latestBasePosition(classId, today);
    const pct = amount === null ? null : shareOfNetAssets(amount, base?.netAssets ?? null);
    return { info, today, base, pct };
  },

  async create(
    { requestCommittee, ...input }: NewOperationInput,
    actorId: string | null,
    now: Date,
    scope?: ManagerScope,
  ) {
    const info = await repository.classInfo(input.classId);
    if (!info)
      throw new AppError('Subclasse não encontrada.', 404, { code: 'CLASSE_NAO_ENCONTRADA' });
    if (scope) await assertFundsInScope(scope, [info.fundId]);
    if (input.instrumentId && !(await repository.instrumentInfo(input.instrumentId))) {
      throw new AppError('O ativo não está no cadastro.', 400, { code: 'ATIVO_INEXISTENTE' });
    }
    const today = dayInSaoPaulo(now);
    const base = await repository.latestBasePosition(input.classId, today);
    const toCommittee = requestCommittee;
    const first = nextStage('solicitacao') as QueuedStage;

    const id = await repository.createOperation(
      {
        ...input,
        // Coluna legada: a análise passou a valer para toda operação, sem depender dela.
        privateCredit: false,
        fundId: info.fundId,
        basePositionId: base?.id ?? null,
        baseDate: base?.date ?? null,
        baseNetAssets: base?.netAssets ?? null,
        pctOfNetAssets: shareOfNetAssets(input.amount, base?.netAssets ?? null),
        requiresCommittee: toCommittee,
        requestedBy: actorId,
      },
      (operationId) =>
        workItem(
          {
            id: operationId,
            side: input.side,
            assetLabel: input.assetLabel,
            amount: input.amount,
            fundId: info.fundId,
            requiresCommittee: toCommittee,
          },
          info.fundName,
          first,
          today,
        ),
      now,
    );
    return id;
  },

  async list(filter: { status?: string; fundId?: string }, scope?: ManagerScope) {
    if (scope && filter.fundId) await assertFundsInScope(scope, [filter.fundId]);
    const allowed = scope && !filter.fundId ? await fundIdsInScope(scope) : null;
    const rows = await repository.listOperations({
      ...filter,
      fundIds: allowed ? [...allowed] : undefined,
    });
    const [funds, tasks] = await Promise.all([
      repository.fundNames([...new Set(rows.map((r) => r.fundId))]),
      repository.openTasksOf(rows.map((r) => r.id)),
    ]);
    const users = await repository.userNames(rows.map((r) => r.requestedBy ?? ''));
    return rows.map((row) => ({
      row,
      fundName: funds.get(row.fundId) ?? row.fundId,
      requestedByName: row.requestedBy ? (users.get(row.requestedBy) ?? null) : null,
      situation: operationSituation(toStageRecords(row.events)),
      task: tasks.find((t) => t.subjectId === row.id) ?? null,
    }));
  },

  async detail(id: string, scope?: ManagerScope) {
    const row = await repository.findOperation(id);
    if (!row) throw notFound();
    if (scope) await assertFundsInScope(scope, [row.fundId]);
    const info = await repository.classInfo(row.classId);
    const situation = operationSituation(toStageRecords(row.events));
    const userIds = row.events.flatMap((e) => [
      e.recordedBy ?? '',
      ...e.bookings.map((b) => b.linkedBy ?? ''),
    ]);
    const instrumentIds = [
      row.instrumentId ?? '',
      ...row.events.flatMap((e) => e.bookings.map((b) => b.boleta.instrumentId)),
    ].filter(Boolean);
    const [users, instruments, tasks] = await Promise.all([
      repository.userNames(userIds),
      repository.instrumentNames(instrumentIds),
      repository.openTasksOf([row.id]),
    ]);

    // O que a etapa atual precisa para ser registrada.
    const items =
      situation.currentStage === 'aprovacao'
        ? await committees.availableItems(row.fundId, row.side)
        : [];
    const candidates =
      situation.currentStage === 'conferencia'
        ? await repository.candidateBookings({
            classId: row.classId,
            kind: row.side,
            fromDate: situation.approvedOn ?? iso(row.requestedAt),
            instrumentId: row.instrumentId,
          })
        : [];
    const candidateNames = await repository.instrumentNames(candidates.map((c) => c.instrumentId));

    // Negócio antes da aprovação é sinalizado, não perdoado (regra 20 do pacote).
    const early = situation.approvedOn
      ? row.events
          .flatMap((e) => e.bookings)
          .filter((b) => iso(b.boleta.tradeDate) < (situation.approvedOn ?? ''))
      : [];
    const caveats = [
      ...situation.caveats,
      ...early.map(
        (b) =>
          `Boleta de ${iso(b.boleta.tradeDate).split('-').reverse().join('/')} executada antes da aprovação.`,
      ),
    ];

    return {
      row,
      info,
      situation: { ...situation, caveats },
      users,
      instruments: new Map([...instruments, ...candidateNames]),
      task: tasks[0] ?? null,
      items,
      candidates,
    };
  },

  /** Registra uma etapa (menos a solicitação, que nasce com a operação). */
  async record(
    id: string,
    stage: Exclude<Stage, 'solicitacao'>,
    input: StageInput,
    actorId: string | null,
    now: Date,
    scope?: ManagerScope,
  ) {
    const row = await repository.findOperation(id);
    if (!row) throw notFound();
    if (scope) await assertFundsInScope(scope, [row.fundId]);
    const side = row.side as Side;
    const status = row.status as OperationStatus;
    const situation = operationSituation(toStageRecords(row.events));
    const problem = stageProblem(situation, status, stage);
    if (problem) throw new AppError(problem, 409, { code: 'ETAPA_FORA_DE_ORDEM' });

    const today = dayInSaoPaulo(now);
    const amount = Number(row.amount.toString());
    let result = input.result;
    const note = input.note;
    const event: repository.NewEvent = { kind: stage, result, note };
    let committeeItemId: string | null | undefined;
    let bookingEntryIds: string[] = [];

    if (stage === 'pretrade') {
      const simulated = await this.simulate(row, today, now);
      result = simulated.result;
      event.impact = simulated.impact as unknown as Prisma.InputJsonValue;
      event.engineVersion = SIMULATOR_ENGINE_VERSION;
    }

    if (stage === 'aprovacao') {
      const itemId = input.committeeItemId ?? null;
      if (result !== 'negativo' && row.requiresCommittee && !itemId) {
        throw new AppError(
          'A operação foi levada ao comitê: escolha o item da ata do comitê que a aprova.',
          409,
          { code: 'ATA_OBRIGATORIA' },
        );
      }
      if (itemId && result !== 'negativo') {
        const item = await committees.findItem(itemId);
        if (!item)
          throw new AppError('Item da ata não encontrado.', 404, { code: 'ITEM_NAO_ENCONTRADO' });
        const itemProblem = committeeItemProblem(
          {
            id: item.id,
            side: item.side,
            instrumentId: item.instrumentId,
            assetLabel: item.assetLabel,
            maxAmount: Number(item.maxAmount.toString()),
            minute: {
              fundId: item.minute.fundId,
              status: item.minute.status as 'fechada',
              decision: item.minute.decision as 'aprovado' | null,
              legacy: item.minute.legacy,
              meetingDate: iso(item.minute.meetingDate),
            },
            consumedBy: item.operation?.id ?? null,
          },
          {
            id: row.id,
            fundId: row.fundId,
            side: row.side,
            instrumentId: row.instrumentId,
            amount,
          },
        );
        if (itemProblem) throw new AppError(itemProblem, 409, { code: 'ITEM_DA_ATA_INVALIDO' });
        event.committeeItemId = item.id;
        event.approvedOn = iso(item.minute.meetingDate);
        committeeItemId = item.id;
      } else {
        event.approvedOn = result === 'negativo' ? null : today;
        // Reprovar ou aprovar sem a ata libera o item que uma aprovação anterior tinha usado.
        committeeItemId = null;
      }
    }

    const segregation = segregationProblem(situation, stage, actorId, !!event.committeeItemId);
    if (segregation) throw new AppError(segregation, 403, { code: 'SEGREGACAO_DE_FUNCOES' });

    if (stage === 'ordem') {
      event.orderDate = input.orderDate ?? today;
      event.orderQuantity = input.orderQuantity ?? null;
      event.orderPrice = input.orderPrice ?? null;
      event.counterparty = input.counterparty ?? null;
    }

    if (stage === 'conferencia') {
      bookingEntryIds = [...new Set(input.boletaIds ?? [])];
      if (result !== 'negativo' && bookingEntryIds.length === 0) {
        throw new AppError('Escolha ao menos uma boleta que executou a operação.', 400, {
          code: 'SEM_BOLETA',
        });
      }
      if (result === 'negativo') bookingEntryIds = [];
      const entries = await repository.bookingEntries(bookingEntryIds);
      for (const entryId of bookingEntryIds) {
        const entry = entries.find((e) => e.id === entryId);
        const reason = !entry
          ? 'Boleta não encontrada.'
          : entry.classId !== row.classId
            ? 'A boleta é de outra subclasse.'
            : entry.kind !== row.side
              ? 'A boleta não é do mesmo sentido da operação.'
              : entry.status === 'cancelada'
                ? 'A boleta foi cancelada.'
                : entry.booking
                  ? 'A boleta já explica outra operação.'
                  : row.instrumentId && entry.instrumentId !== row.instrumentId
                    ? 'A boleta é de outro ativo.'
                    : null;
        if (reason) throw new AppError(reason, 409, { code: 'BOLETA_INVALIDA' });
      }
    }

    event.result = result;
    event.note = note;
    const newStatus = statusAfter(stage, result, status);
    const outcome = taskOutcome(stage, result, newStatus);
    const fundName = (await repository.classInfo(row.classId))?.fundName ?? row.fundId;
    const open = outcome.open
      ? workItem(
          {
            id: row.id,
            side,
            assetLabel: row.assetLabel,
            amount,
            fundId: row.fundId,
            requiresCommittee: row.requiresCommittee,
          },
          fundName,
          outcome.open,
          today,
        )
      : null;

    const saved = await repository.recordEvent({
      operationId: row.id,
      expectedStatus: row.status,
      expectedEvents: row.events.length,
      event,
      statusAfter: newStatus,
      committeeItemId,
      bookingEntryIds,
      queue: {
        resolveKinds: outcome.closeOwn ? [stage] : [],
        cancelOpen: outcome.cancelOpen,
        open,
        comment: `Etapa registrada na esteira: ${stage}, ${result}.`,
      },
      actorId,
      now,
    });
    if ('conflict' in saved) {
      throw new AppError('Outra pessoa registrou esta operação agora. Recarregue e confira.', 409, {
        code: 'REGISTRO_CONCORRENTE',
      });
    }
    return { eventId: saved.eventId, status: newStatus, result };
  },

  /** O pré-trade no servidor, sobre a carteira-base congelada na solicitação. */
  async simulate(row: repository.OperationRow, today: string, now: Date) {
    const base = row.basePositionId ? await repository.basePositionById(row.basePositionId) : null;
    if (!base) {
      throw new AppError(
        'A operação não tem carteira-base: sem a carteira da subclasse, o pré-trade não roda.',
        409,
        { code: 'SEM_CARTEIRA_BASE' },
      );
    }
    const { unknownBlocks } = toPretradePositions(base.lines);
    if (unknownBlocks.length > 0) {
      throw new AppError(
        `A carteira-base tem blocos que o pré-trade não conhece: ${unknownBlocks.join(', ')}.`,
        409,
        { code: 'BLOCO_DESCONHECIDO' },
      );
    }
    // Motor 1.1.0: as regras cadastradas do fundo, a liquidez e o risco (decisão de 15/11/2026).
    const issuer = row.issuerLabel?.replace(/\D/g, '') ?? '';
    const run = await runOn({
      fundId: row.fundId,
      classId: row.classId,
      base,
      trades: [
        {
          side: row.side as Side,
          instrumentId: row.instrumentId,
          segment: row.instrumentId ? null : (row.segment as Segment),
          description: row.assetLabel,
          issuerCnpj: issuer.length === 14 ? issuer : null,
          indexer: row.indexer,
          amount: Number(row.amount.toString()),
          quantity: num(row.quantity),
          unitPrice: num(row.unitPrice),
          rate: num(row.rate),
          maturity: row.maturity ? iso(row.maturity) : null,
        },
      ],
      flows: [],
      today,
      now,
    });
    return {
      result: pretradeResult(run.simulation.counts),
      impact: freezeSimulation(run.simulation, base.date, now),
    };
  },

  async cancel(
    id: string,
    reason: string,
    actorId: string | null,
    now: Date,
    scope?: ManagerScope,
  ) {
    const row = await repository.findOperation(id);
    if (!row) throw notFound();
    if (scope) await assertFundsInScope(scope, [row.fundId]);
    if (row.status !== 'em_andamento') {
      throw new AppError('A operação não está mais em andamento.', 409, {
        code: 'OPERACAO_ENCERRADA',
      });
    }
    const saved = await repository.recordEvent({
      operationId: row.id,
      expectedStatus: row.status,
      expectedEvents: row.events.length,
      event: { kind: 'cancelamento', result: null, note: reason },
      statusAfter: 'cancelada',
      committeeItemId: null,
      queue: {
        resolveKinds: [],
        cancelOpen: true,
        open: null,
        comment: `Operação cancelada: ${reason}`,
      },
      actorId,
      now,
    });
    if ('conflict' in saved) {
      throw new AppError('Outra pessoa registrou esta operação agora. Recarregue e confira.', 409, {
        code: 'REGISTRO_CONCORRENTE',
      });
    }
    return { eventId: saved.eventId };
  },
};
