import type { Prisma } from '@prisma/client';

import type { WorkItemDraft } from '@shared/database/workQueue';
import { isValidArea } from '@shared/domain/areas';
import { dayInSaoPaulo } from '@shared/domain/calendar';
import { AppError } from '@shared/errors';

import * as committees from '../repositories/committeeRepository';
import * as repository from '../repositories/tradingRepository';
import {
  DEFAULT_APPROVAL_LIMIT_PCT,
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
  requiresCommittee,
  segregationProblem,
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

/** A fila da ordem é a mesa do ativo (pelo cadastro), quando há uma área com esse nome. */
async function orderAreaOf(instrumentId: string | null): Promise<string | null> {
  if (!instrumentId) return null;
  const info = await repository.instrumentInfo(instrumentId);
  const area = info ? `mesa-${info.desk}` : null;
  return area && isValidArea(area) ? area : null;
}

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
  orderArea: string | null,
): WorkItemDraft {
  const task = stageTask(
    { side: op.side, assetLabel: op.assetLabel, fundName, amount: op.amount },
    stage,
    today,
    op.requiresCommittee,
    orderArea,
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

/** A alçada vigente do fundo no dia: a linha cadastrada, ou o padrão de 5%. */
async function limitAt(fundId: string, date: string) {
  const row = await repository.approvalLimitAt(fundId, date);
  return row
    ? { pct: Number(row.limitPct.toString()), id: row.id, validFrom: iso(row.validFrom) }
    : { pct: DEFAULT_APPROVAL_LIMIT_PCT, id: null, validFrom: null };
}

export interface NewOperationInput {
  classId: string;
  instrumentId: string | null;
  side: Side;
  segment: Segment;
  privateCredit: boolean;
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
  ledgerEntryIds?: string[];
}

export const tradingService = {
  classes: () => repository.classOptions(),

  /** O que a solicitação vai congelar: data-base, PL, alçada e se vai ao comitê. */
  async preview(classId: string, amount: number | null, now: Date) {
    const info = await repository.classInfo(classId);
    if (!info) throw new AppError('Classe não encontrada.', 404, { code: 'CLASSE_NAO_ENCONTRADA' });
    const today = dayInSaoPaulo(now);
    const base = await repository.latestBasePosition(classId, today);
    const limit = await limitAt(info.fundId, today);
    const committee =
      amount === null ? null : requiresCommittee(amount, base?.netAssets ?? null, limit.pct);
    return { info, today, base, limit, committee };
  },

  async create(input: NewOperationInput, actorId: string | null, now: Date) {
    const info = await repository.classInfo(input.classId);
    if (!info) throw new AppError('Classe não encontrada.', 404, { code: 'CLASSE_NAO_ENCONTRADA' });
    if (input.instrumentId && !(await repository.instrumentInfo(input.instrumentId))) {
      throw new AppError('O ativo não está no cadastro.', 400, { code: 'ATIVO_INEXISTENTE' });
    }
    const today = dayInSaoPaulo(now);
    const base = await repository.latestBasePosition(input.classId, today);
    const limit = await limitAt(info.fundId, today);
    const committee = requiresCommittee(input.amount, base?.netAssets ?? null, limit.pct);
    const first = nextStage(input.side, input.privateCredit, 'solicitacao') as QueuedStage;
    const orderArea = await orderAreaOf(input.instrumentId);

    const id = await repository.createOperation(
      {
        ...input,
        fundId: info.fundId,
        basePositionId: base?.id ?? null,
        baseDate: base?.date ?? null,
        baseNetAssets: base?.netAssets ?? null,
        approvalLimitPct: limit.pct,
        approvalLimitId: limit.id,
        pctOfNetAssets: committee.pct,
        requiresCommittee: committee.required,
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
            requiresCommittee: committee.required,
          },
          info.fundName,
          first,
          today,
          orderArea,
        ),
      now,
    );
    return id;
  },

  async list(filter: { status?: string; fundId?: string }) {
    const rows = await repository.listOperations(filter);
    const [funds, tasks] = await Promise.all([
      repository.fundNames([...new Set(rows.map((r) => r.fundId))]),
      repository.openTasksOf(rows.map((r) => r.id)),
    ]);
    const users = await repository.userNames(rows.map((r) => r.requestedBy ?? ''));
    return rows.map((row) => ({
      row,
      fundName: funds.get(row.fundId) ?? row.fundId,
      requestedByName: row.requestedBy ? (users.get(row.requestedBy) ?? null) : null,
      situation: operationSituation(
        { side: row.side as Side, privateCredit: row.privateCredit },
        toStageRecords(row.events),
      ),
      task: tasks.find((t) => t.subjectId === row.id) ?? null,
    }));
  },

  async detail(id: string) {
    const row = await repository.findOperation(id);
    if (!row) throw notFound();
    const info = await repository.classInfo(row.classId);
    const situation = operationSituation(
      { side: row.side as Side, privateCredit: row.privateCredit },
      toStageRecords(row.events),
    );
    const userIds = row.events.flatMap((e) => [
      e.recordedBy ?? '',
      ...e.bookings.map((b) => b.linkedBy ?? ''),
    ]);
    const instrumentIds = [
      row.instrumentId ?? '',
      ...row.events.flatMap((e) =>
        e.bookings.flatMap((b) => b.ledgerEntry.legs.map((l) => l.instrumentId ?? '')),
      ),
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
    const candidateNames = await repository.instrumentNames(
      candidates.flatMap((c) => c.legs.map((l) => l.instrumentId ?? '')).filter(Boolean),
    );

    // Negócio antes da aprovação é sinalizado, não perdoado (regra 20 do pacote).
    const early = situation.approvedOn
      ? row.events
          .flatMap((e) => e.bookings)
          .filter((b) => iso(b.ledgerEntry.tradeDate) < (situation.approvedOn ?? ''))
      : [];
    const caveats = [
      ...situation.caveats,
      ...early.map(
        (b) =>
          `Boleta de ${iso(b.ledgerEntry.tradeDate).split('-').reverse().join('/')} executada antes da aprovação.`,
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
  ) {
    const row = await repository.findOperation(id);
    if (!row) throw notFound();
    const side = row.side as Side;
    const status = row.status as OperationStatus;
    const situation = operationSituation(
      { side, privateCredit: row.privateCredit },
      toStageRecords(row.events),
    );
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
          'A operação passa da alçada: escolha o item da ata do comitê que a aprova.',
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
      bookingEntryIds = [...new Set(input.ledgerEntryIds ?? [])];
      if (result !== 'negativo' && bookingEntryIds.length === 0) {
        throw new AppError('Escolha ao menos uma boleta do livro que executou a operação.', 400, {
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
            ? 'A boleta é de outra classe.'
            : entry.source !== 'boleta' || entry.kind !== row.side
              ? 'A boleta não é do mesmo sentido da operação.'
              : entry.reversedBy
                ? 'A boleta foi estornada.'
                : entry.tradeBooking
                  ? 'A boleta já explica outra operação.'
                  : row.instrumentId && !entry.legs.some((l) => l.instrumentId === row.instrumentId)
                    ? 'A boleta é de outro ativo.'
                    : null;
        if (reason) throw new AppError(reason, 409, { code: 'BOLETA_INVALIDA' });
      }
    }

    event.result = result;
    event.note = note;
    const newStatus = statusAfter(stage, result, status);
    const outcome = taskOutcome(side, row.privateCredit, stage, result, newStatus);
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
          outcome.open === 'ordem' ? await orderAreaOf(row.instrumentId) : null,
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
        'A operação não tem carteira-base: sem a carteira da classe, o pré-trade não roda.',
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

  async cancel(id: string, reason: string, actorId: string | null, now: Date) {
    const row = await repository.findOperation(id);
    if (!row) throw notFound();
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

  /* ------------------------------------ alçada ------------------------------------ */

  async limits() {
    const rows = await repository.approvalLimits();
    const names = await repository.fundNames([...new Set(rows.map((r) => r.fundId))]);
    const users = await repository.userNames(rows.map((r) => r.recordedBy ?? ''));
    return { rows, names, users };
  },

  async setLimit(
    input: { fundId: string; limitPct: number; validFrom: string; reason: string },
    actorId: string | null,
  ) {
    if (!(await repository.fundExists(input.fundId))) {
      throw new AppError('Fundo não encontrado.', 404, { code: 'FUNDO_NAO_ENCONTRADO' });
    }
    return repository.createApprovalLimit({ ...input, recordedBy: actorId });
  },
};
