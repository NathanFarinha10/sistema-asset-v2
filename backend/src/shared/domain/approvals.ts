import type { Capability } from './capabilities';

/**
 * O segundo olho (pacote atividades; decisão do usuário de 09/11/2026: quem pede nunca aprova).
 * Cada tipo de pedido tem um executor, registrado pelo módulo dono do dado: o módulo de
 * Aprovações decide, e o executor aplica. Assim Aprovações não importa o livro, nem o livro
 * importa Aprovações.
 */
export interface ApprovalExecutor {
  kind: string;
  /** Como o tipo aparece na lista ("Estorno de lançamento"). */
  label: string;
  /** A capacidade que o aprovador precisa ter: a mesma de quem faria a escrita. */
  capability: Capability;
  /** Onde ver o objeto do pedido, na plataforma. */
  whereToSee?: (request: { subjectId: string; payload: unknown }) => string | null;
  /**
   * Aplica o pedido aprovado. Confere de novo as regras no momento da execução (o mundo pode
   * ter mudado desde o pedido) e devolve o resultado para o registro.
   */
  execute: (request: {
    subjectId: string;
    payload: unknown;
    reason: string;
    requestedBy: string;
    approvedBy: string;
  }) => Promise<Record<string, unknown>>;
}

const executors = new Map<string, ApprovalExecutor>();

export function registerApprovalExecutor(executor: ApprovalExecutor): void {
  executors.set(executor.kind, executor);
}

export function approvalExecutor(kind: string): ApprovalExecutor | null {
  return executors.get(kind) ?? null;
}

export function approvalKinds(): ApprovalExecutor[] {
  return [...executors.values()];
}

export const APPROVAL_STATUSES = ['pendente', 'aprovado', 'devolvido', 'cancelado'] as const;
export type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];

export type ApprovalAction = 'aprovar' | 'devolver' | 'cancelar';

export interface ApprovalActor {
  userId: string;
  /** Tem a capacidade do tipo do pedido. */
  capable: boolean;
}

export type ApprovalDecision =
  { ok: true; status: ApprovalStatus } | { ok: false; code: string; message: string };

const refuse = (code: string, message: string): ApprovalDecision => ({ ok: false, code, message });

/**
 * As regras da decisão, puras:
 * - só o pedido pendente recebe decisão;
 * - quem pediu não aprova nem devolve o próprio pedido (sem exceção);
 * - aprovar e devolver pedem a capacidade do tipo; devolver pede o motivo;
 * - cancelar é de quem pediu;
 * - o pedido direcionado (`assignedTo`, 7/12/2026) é decidido só pela pessoa escolhida por quem
 *   pediu: ela aprova ou devolve mesmo que seja a própria autora do pedido, e a capacidade do
 *   tipo não se confere, porque a escolha já foi feita.
 */
export function decideApproval(
  request: { status: string; requestedBy: string; assignedTo?: string | null },
  action: ApprovalAction,
  actor: ApprovalActor,
  note: string | null,
): ApprovalDecision {
  if (request.status !== 'pendente') {
    return refuse('PEDIDO_FECHADO', 'O pedido não está mais pendente.');
  }
  const own = request.requestedBy === actor.userId;
  if (action === 'cancelar') {
    return own
      ? { ok: true, status: 'cancelado' }
      : refuse('SO_QUEM_PEDIU', 'Só quem pediu cancela o pedido; quem aprova pode devolver.');
  }
  if (request.assignedTo) {
    if (request.assignedTo !== actor.userId) {
      return refuse('NAO_E_O_APROVADOR', 'Este pedido foi direcionado a outra pessoa.');
    }
    if (action === 'devolver') {
      return note
        ? { ok: true, status: 'devolvido' }
        : refuse('MOTIVO_OBRIGATORIO', 'Diga por que o pedido está sendo devolvido.');
    }
    return { ok: true, status: 'aprovado' };
  }
  if (own) {
    return refuse(
      'AUTOAPROVACAO',
      'Quem pede não aprova: o pedido precisa do segundo olho de outra pessoa.',
    );
  }
  if (!actor.capable) {
    return refuse('SEM_PERMISSAO', 'Seu papel não permite decidir este tipo de pedido.');
  }
  if (action === 'devolver') {
    return note
      ? { ok: true, status: 'devolvido' }
      : refuse('MOTIVO_OBRIGATORIO', 'Diga por que o pedido está sendo devolvido.');
  }
  return { ok: true, status: 'aprovado' };
}
