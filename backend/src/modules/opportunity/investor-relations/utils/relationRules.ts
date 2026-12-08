import { cnpjDigits, isValidCnpj } from '@shared/domain/cnpj';
import { cpfDigits, isValidCpf } from '@shared/domain/cpf';

/**
 * Relações com Investidores (pedido do usuário de 9/12/2026). Regras puras.
 *
 * - O **cadastro** guarda investidores, distribuidores, prestadores de serviço e originadores. O
 *   lead pode nascer sem CPF/CNPJ; o documento, quando vem, é conferido.
 * - A **prospecção** é um fluxo de etapas (Início, Entrar em contato, Agendar reunião, Follow-up)
 *   que termina em **Fechada** (ganho) ou **Perdida** (com motivo). Voltar a uma etapa reabre.
 * - A **tarefa** de captação tem coluna própria, prioridade, prazo e um responsável; ela aparece
 *   em Atividades, na lista da pessoa responsável.
 *
 * As listas de instituição, área e classificação são catálogos no código: o sistema anterior
 * mostrava essas opções sem dizer a regra de cada uma (pacote oportunidades, divergências).
 */

const opts = <T extends string>(pairs: [T, string][]) =>
  pairs.map(([id, label]) => ({ id, label }));

export const PARTY_STAGES = [
  { id: 'inicio', label: 'Início' },
  { id: 'entrar_em_contato', label: 'Entrar em contato' },
  { id: 'agendar_reuniao', label: 'Agendar reunião' },
  { id: 'follow_up', label: 'Follow-up' },
] as const;
export const WON_STAGE = 'fechada';
export const LOST_STAGE = 'perdida';
export const ALL_STAGES: { id: string; label: string }[] = [
  ...PARTY_STAGES,
  { id: WON_STAGE, label: 'Fechada' },
  { id: LOST_STAGE, label: 'Perdida' },
];
export const PARTY_STAGE_IDS = ALL_STAGES.map((s) => s.id) as [string, ...string[]];
export const stageLabel = (id: string) => ALL_STAGES.find((s) => s.id === id)?.label ?? id;
export const isClosedStage = (id: string) => id === WON_STAGE || id === LOST_STAGE;

export type PartyStatus = 'aberto' | 'ganho' | 'perdido';
export const PARTY_STATUSES: { id: PartyStatus; label: string }[] = [
  { id: 'aberto', label: 'Aberto' },
  { id: 'ganho', label: 'Ganho' },
  { id: 'perdido', label: 'Perdido' },
];
export const partyStatus = (stage: string): PartyStatus =>
  stage === WON_STAGE ? 'ganho' : stage === LOST_STAGE ? 'perdido' : 'aberto';

export const PLAYER_TYPES = opts([
  ['investidor', 'Investidor'],
  ['distribuidor', 'Distribuidor'],
  ['prestador', 'Prestador de serviço'],
  ['originador', 'Originador'],
]);

export const INSTITUTION_TYPES = opts([
  ['banco', 'Banco'],
  ['family_office', 'Family Office'],
  ['fundacao', 'Fundação'],
  ['plataforma', 'Plataforma'],
  ['rpps', 'RPPS'],
  ['seguradora', 'Seguradora'],
  ['escritorio', 'Escritório de investimentos'],
  ['pessoa_fisica', 'Pessoa física'],
  ['outra', 'Outra'],
]);

export const AREAS = opts([
  ['imobiliario', 'Imobiliário'],
  ['credito_estruturado', 'Crédito Estruturado'],
  ['infraestrutura', 'Infraestrutura'],
  ['agro', 'Agro'],
]);

export const CLASSIFICATIONS = opts([
  ['a', 'A — estratégico'],
  ['b', 'B — relevante'],
  ['c', 'C — monitorar'],
]);

export const INTERACTION_KINDS = opts([
  ['ligacao', 'Ligação'],
  ['reuniao', 'Reunião'],
  ['email', 'E-mail'],
  ['mensagem', 'Mensagem'],
  ['outro', 'Outro'],
]);

export const TASK_COLUMNS = [
  { id: 'inicio', label: 'Início' },
  { id: 'entrar_em_contato', label: 'Entrar em contato' },
  { id: 'agendar_reuniao', label: 'Agendar reunião' },
  { id: 'follow_up', label: 'Follow-up' },
] as const;
export const DONE_COLUMN = 'concluida';
export const CANCELED_COLUMN = 'cancelada';
export const ALL_TASK_COLUMNS: { id: string; label: string }[] = [
  ...TASK_COLUMNS,
  { id: DONE_COLUMN, label: 'Concluída' },
  { id: CANCELED_COLUMN, label: 'Cancelada' },
];
export const TASK_COLUMN_IDS = ALL_TASK_COLUMNS.map((c) => c.id) as [string, ...string[]];
export const taskColumnLabel = (id: string) =>
  ALL_TASK_COLUMNS.find((c) => c.id === id)?.label ?? id;
export const isTaskOpen = (column: string) => column !== DONE_COLUMN && column !== CANCELED_COLUMN;

export const TASK_PRIORITIES = opts([
  ['baixa', 'Baixa'],
  ['media', 'Média'],
  ['alta', 'Alta'],
  ['urgente', 'Urgente'],
]);
/** A prioridade da tarefa no item de Atividades. */
export const QUEUE_PRIORITY = {
  baixa: 'LOW',
  media: 'MEDIUM',
  alta: 'HIGH',
  urgente: 'URGENT',
} as const;

const ids = <T extends { id: string }>(list: T[]) => list.map((i) => i.id) as [string, ...string[]];
export const PLAYER_TYPE_IDS = ids(PLAYER_TYPES);
export const INSTITUTION_TYPE_IDS = ids(INSTITUTION_TYPES);
export const AREA_IDS = ids(AREAS);
export const CLASSIFICATION_IDS = ids(CLASSIFICATIONS);
export const INTERACTION_KIND_IDS = ids(INTERACTION_KINDS);
export const TASK_PRIORITY_IDS = ids(TASK_PRIORITIES);

/** O nome de um item de catálogo; o id desconhecido volta como veio. */
export const labelOf = (list: { id: string; label: string }[], id: string | null) =>
  id === null ? null : (list.find((i) => i.id === id)?.label ?? id);

// --------------------------------------------------------------------------------------------
// Documento
// --------------------------------------------------------------------------------------------

export type DocumentCheck =
  { ok: true; document: string | null } | { ok: false; code: string; message: string };

/**
 * O CPF ou CNPJ digitado, só com dígitos. Vazio é "não se sabe ainda" (o lead), e vale. Com
 * dígitos, precisa fechar o dígito verificador; sequência repetida (`00000000000000`) é
 * preenchimento, não identificador (regra 2 de dado).
 */
export function checkDocument(text: string | null | undefined): DocumentCheck {
  const raw = (text ?? '').trim();
  if (!raw) return { ok: true, document: null };
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 14 && isValidCnpj(cnpjDigits(digits))) {
    return { ok: true, document: digits };
  }
  if (digits.length === 11 && isValidCpf(cpfDigits(digits))) {
    return { ok: true, document: digits };
  }
  return {
    ok: false,
    code: 'DOCUMENTO_INVALIDO',
    message: 'O CPF ou CNPJ não confere. Corrija ou deixe em branco.',
  };
}

// --------------------------------------------------------------------------------------------
// Etapa da prospecção
// --------------------------------------------------------------------------------------------

export type MovePlan =
  | { ok: true; closedAt: Date | null; lostReason: string | null }
  | { ok: false; code: string; message: string };

/**
 * Mudar de etapa: a etapa existe, é outra, e a perda pede o motivo. Ao fechar ou perder a
 * relação ganha a data de encerramento; voltar a uma etapa aberta a reabre (a data e o motivo
 * saem, o histórico fica).
 */
export function planPartyMove(
  from: string,
  to: string,
  input: { reason?: string },
  now: Date,
): MovePlan {
  if (!ALL_STAGES.some((s) => s.id === to)) {
    return { ok: false, code: 'ETAPA_INVALIDA', message: 'Esta etapa não existe no fluxo.' };
  }
  if (from === to) {
    return { ok: false, code: 'MESMA_ETAPA', message: 'A relação já está nesta etapa.' };
  }
  if (to === LOST_STAGE) {
    const reason = (input.reason ?? '').trim();
    if (reason.length < 3) {
      return {
        ok: false,
        code: 'MOTIVO_OBRIGATORIO',
        message: 'Diga por que a relação foi perdida.',
      };
    }
    return { ok: true, closedAt: now, lostReason: reason };
  }
  return { ok: true, closedAt: isClosedStage(to) ? now : null, lostReason: null };
}

// --------------------------------------------------------------------------------------------
// Tarefa
// --------------------------------------------------------------------------------------------

export type TaskMovePlan =
  | { ok: true; doneAt: Date | null; closeItem: 'RESOLVED' | 'CANCELED' | null }
  | { ok: false; code: string; message: string };

/**
 * Mover a tarefa de coluna. Concluir resolve o item de Atividades; cancelar o cancela; tarefa
 * concluída ou cancelada não se move (corrigir é abrir outra).
 */
export function planTaskMove(from: string, to: string, now: Date): TaskMovePlan {
  if (!ALL_TASK_COLUMNS.some((c) => c.id === to)) {
    return { ok: false, code: 'COLUNA_INVALIDA', message: 'Esta coluna não existe no quadro.' };
  }
  if (!isTaskOpen(from)) {
    return { ok: false, code: 'TAREFA_ENCERRADA', message: 'A tarefa já está encerrada.' };
  }
  if (from === to) {
    return { ok: false, code: 'MESMA_COLUNA', message: 'A tarefa já está nesta coluna.' };
  }
  if (to === DONE_COLUMN) return { ok: true, doneAt: now, closeItem: 'RESOLVED' };
  if (to === CANCELED_COLUMN) return { ok: true, doneAt: null, closeItem: 'CANCELED' };
  return { ok: true, doneAt: null, closeItem: null };
}
