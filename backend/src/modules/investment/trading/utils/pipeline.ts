import { addBusinessDays } from '@shared/domain/calendar';

import {
  FALLBACK_ORDER_AREA,
  RESULT_LABELS,
  SIDE_LABELS,
  STAGE_AREAS,
  STAGE_DESCRIPTIONS,
  STAGE_DUE_BUSINESS_DAYS,
  STAGE_LABELS,
  STAGES,
  type OperationSituation,
  type OperationStatus,
  type QueuedStage,
  type Result,
  type Side,
  type Stage,
  type StageRecord,
  type StageSituation,
} from '../types/trading.types';

/**
 * Regras puras da esteira (portadas de `esteira-helpers` do sistema anterior, com os 31
 * testes; pacote esteira-e-comite). Sem banco: recebem a operação e os registros e dizem onde
 * ela está, o que pode ser registrado agora e o que a fila faz.
 *
 * Divergências do sistema anterior (seção "Divergências" do pacote):
 * - a autoaprovação sem comitê é bloqueio (`segregationProblem`), não ressalva;
 * - quem aprova não registra a ordem, e quem registra a ordem não confere;
 * - o prazo da fila conta dias úteis;
 * - o PL da alçada é o da data-base congelada na solicitação (`requiresCommittee` recebe o PL
 *   já congelado).
 */

/** Compra de crédito privado passa pela análise; o resto vai direto ao pré-trade. */
export function requiredStages(side: Side, privateCredit: boolean): Stage[] {
  return STAGES.filter((stage) => stage !== 'analise' || (side === 'compra' && privateCredit));
}

/**
 * Vai ao comitê quando passa da alçada (% do PL); igual ao limite ainda é alçada do gestor.
 * Sem PL conhecido, vai: na dúvida, a instância maior decide.
 */
export function requiresCommittee(
  amount: number,
  netAssets: number | null,
  limitPct: number,
): { required: boolean; pct: number | null } {
  if (netAssets == null || netAssets <= 0) return { required: true, pct: null };
  const pct = (amount / netAssets) * 100;
  return { required: pct > limitPct, pct };
}

const latestByStage = (records: StageRecord[]): Map<Stage, StageRecord> => {
  const latest = new Map<Stage, StageRecord>();
  const ordered = [...records].sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));
  for (const record of ordered) latest.set(record.stage, record);
  return latest;
};

/** Feita = registrada com resultado que deixa seguir (positivo ou com ressalvas). */
const isDone = (record: StageRecord | null | undefined): boolean =>
  !!record && record.result !== 'negativo';

export function operationSituation(
  operation: { side: Side; privateCredit: boolean },
  records: StageRecord[],
): OperationSituation {
  const required = new Set(requiredStages(operation.side, operation.privateCredit));
  const latest = latestByStage(records);
  const stages: StageSituation[] = STAGES.map((stage) => {
    const record = latest.get(stage) ?? null;
    return { stage, required: required.has(stage), record, done: isDone(record) };
  });
  const currentStage = stages.find((s) => s.required && !s.done)?.stage ?? null;

  const caveats: string[] = [];
  for (const s of stages) {
    if (s.record?.result === 'ressalvas') {
      const label = RESULT_LABELS[s.stage].ressalvas.toLowerCase();
      caveats.push(
        `${STAGE_LABELS[s.stage]}: ${label}${s.record.note ? ` — ${s.record.note}` : ''}`,
      );
    }
  }

  const approval = latest.get('aprovacao');
  return {
    stages,
    currentStage,
    caveats,
    approvedOn: isDone(approval)
      ? (approval?.approvedOn ?? approval?.recordedAt.slice(0, 10) ?? null)
      : null,
  };
}

/**
 * Pode registrar esta etapa agora? A esteira anda em ordem: só a etapa atual, ou refazer a
 * última feita enquanto nada depois dela foi registrado. Devolve o motivo da recusa, ou null.
 */
export function stageProblem(
  situation: OperationSituation,
  status: OperationStatus,
  stage: Stage,
): string | null {
  if (status !== 'em_andamento') return 'A operação não está mais em andamento.';
  const target = situation.stages.find((s) => s.stage === stage);
  if (!target?.required) return 'Esta operação não passa por esta etapa.';
  const index = STAGES.indexOf(stage);
  const pendingBefore = situation.stages.find((s, i) => i < index && s.required && !s.done);
  if (pendingBefore) return `Falta a etapa anterior: ${STAGE_LABELS[pendingBefore.stage]}.`;
  const recordedAfter = situation.stages.find((s, i) => i > index && s.record);
  if (recordedAfter)
    return 'Uma etapa posterior já foi registrada; esta não pode mais ser refeita.';
  return null;
}

/**
 * Segregação de funções (decisão do usuário, 09/11/2026), como bloqueio:
 * - quem solicitou não aprova sem o comitê;
 * - quem aprovou não registra a ordem;
 * - quem registrou a ordem não confere.
 * Sem pessoa conhecida (ambiente sem autenticação), não há o que comparar.
 */
export function segregationProblem(
  situation: OperationSituation,
  stage: Stage,
  actorId: string | null,
  viaCommittee: boolean,
): string | null {
  if (!actorId) return null;
  const by = (s: Stage) => situation.stages.find((x) => x.stage === s)?.record?.recordedBy ?? null;
  if (stage === 'aprovacao' && !viaCommittee && by('solicitacao') === actorId) {
    return 'Quem solicitou a operação não pode aprová-la sem o comitê.';
  }
  if (stage === 'ordem' && by('aprovacao') === actorId) {
    return 'Quem aprovou a operação não pode registrar a ordem.';
  }
  if (stage === 'conferencia' && by('ordem') === actorId) {
    return 'Quem registrou a ordem não pode conferi-la.';
  }
  return null;
}

/** O status da operação depois de registrar uma etapa. */
export function statusAfter(
  stage: Stage,
  result: Result,
  current: OperationStatus,
): OperationStatus {
  if (result === 'negativo' && (stage === 'analise' || stage === 'aprovacao')) return 'reprovada';
  if (result === 'negativo' && (stage === 'ordem' || stage === 'conferencia')) return 'cancelada';
  if (stage === 'conferencia') return 'concluida';
  return current;
}

/**
 * Resultado do pré-trade a partir da simulação: bloqueante desenquadra; alerta ou rompimento
 * novo é "com alertas"; o resto enquadra.
 */
export function pretradeResult(simulation: {
  blocking: number;
  warnings: number;
  newBreaches: number;
}): Result {
  if (simulation.blocking > 0) return 'negativo';
  if (simulation.warnings > 0 || simulation.newBreaches > 0) return 'ressalvas';
  return 'positivo';
}

/* ------------------------------ a fila de cada etapa ------------------------------ */

/** A próxima etapa exigida depois desta; nula quando esta é a última. */
export function nextStage(side: Side, privateCredit: boolean, stage: Stage): Stage | null {
  const required = requiredStages(side, privateCredit);
  return required[required.indexOf(stage) + 1] ?? null;
}

export interface StageTask {
  title: string;
  description: string;
  priority: 'HIGH' | 'MEDIUM';
  area: string;
  dueDate: string;
}

/**
 * A atividade que a etapa abre na fila da área. O título começa por "Esteira ·" para se
 * reconhecer no quadro; a aprovação que vai ao comitê sai com prioridade alta, porque é a que
 * mais trava. A ordem vai para a mesa do ativo (`orderArea`), ou para a gestão sem mesa.
 */
export function stageTask(
  operation: { side: Side; assetLabel: string; fundName: string; amount: number },
  stage: QueuedStage,
  today: string,
  committee: boolean,
  orderArea: string | null = null,
): StageTask {
  const amount = operation.amount.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const toCommittee = stage === 'aprovacao' && committee;
  return {
    title: `Esteira · ${STAGE_LABELS[stage]} · ${SIDE_LABELS[operation.side]} ${operation.assetLabel} — ${operation.fundName}`,
    description: `${STAGE_DESCRIPTIONS[stage]} Operação de ${amount}.${
      toCommittee ? ' Acima da alçada: precisa da ata do comitê.' : ''
    } Registre a etapa em Operação › Trading › Esteira.`,
    priority: toCommittee ? 'HIGH' : 'MEDIUM',
    area: stage === 'ordem' ? (orderArea ?? FALLBACK_ORDER_AREA) : STAGE_AREAS[stage],
    dueDate: addBusinessDays(today, STAGE_DUE_BUSINESS_DAYS[stage]),
  };
}

/**
 * O que o registro de uma etapa faz com as atividades da operação:
 * - etapa feita: conclui a atividade dela e abre a da próxima etapa;
 * - pré-trade desenquadrado: a atividade continua aberta, para refazer;
 * - operação reprovada ou cancelada: conclui a da etapa (o trabalho foi feito, com resultado
 *   negativo) e cancela qualquer outra aberta.
 */
export function taskOutcome(
  side: Side,
  privateCredit: boolean,
  stage: Stage,
  result: Result,
  newStatus: OperationStatus,
): { closeOwn: boolean; cancelOpen: boolean; open: QueuedStage | null } {
  if (newStatus === 'reprovada' || newStatus === 'cancelada') {
    return { closeOwn: true, cancelOpen: true, open: null };
  }
  if (result === 'negativo') return { closeOwn: false, cancelOpen: false, open: null };
  const next = newStatus === 'em_andamento' ? nextStage(side, privateCredit, stage) : null;
  return { closeOwn: true, cancelOpen: false, open: next === 'solicitacao' ? null : next };
}
