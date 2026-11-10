/**
 * Atividades › Solicitações (pacote atividades; decisão do usuário de 09/11/2026: o básico). O
 * sistema anterior não tinha esta tela: o pedido de outra área ou de fora chegava por e-mail e
 * virava tarefa à mão, sem registro de quem pediu. Aqui o pedido é registrado, triado para uma
 * área, vira tarefa na fila dela e é encerrado com a resposta.
 */

export const REQUEST_STATUSES = [
  'nova',
  'triada',
  'em_atendimento',
  'atendida',
  'recusada',
] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export const REQUEST_STATUS_LABELS: Record<RequestStatus, string> = {
  nova: 'Nova',
  triada: 'Triada',
  em_atendimento: 'Em atendimento',
  atendida: 'Atendida',
  recusada: 'Recusada',
};

export const REQUESTER_KINDS = [
  'interno',
  'cotista',
  'administrador',
  'auditor',
  'regulador',
  'outro',
] as const;
export type RequesterKind = (typeof REQUESTER_KINDS)[number];

export const REQUESTER_KIND_LABELS: Record<RequesterKind, string> = {
  interno: 'Área interna',
  cotista: 'Cotista',
  administrador: 'Administrador',
  auditor: 'Auditor',
  regulador: 'Regulador',
  outro: 'Outro',
};

export const REQUEST_CHANNELS = ['email', 'telefone', 'reuniao', 'sistema', 'outro'] as const;
export type RequestChannel = (typeof REQUEST_CHANNELS)[number];

export const REQUEST_CHANNEL_LABELS: Record<RequestChannel, string> = {
  email: 'E-mail',
  telefone: 'Telefone',
  reuniao: 'Reunião',
  sistema: 'Sistema',
  outro: 'Outro',
};

export const isOpenRequest = (status: string): boolean =>
  status === 'nova' || status === 'triada' || status === 'em_atendimento';

export type RequestAction =
  | { type: 'triar'; areaSlug: string }
  | { type: 'converter' }
  | { type: 'encerrar'; outcome: 'atendida' | 'recusada'; note: string | null };

export type RequestTransition =
  { ok: true; status: RequestStatus } | { ok: false; code: string; message: string };

const refuse = (code: string, message: string): RequestTransition => ({ ok: false, code, message });

/**
 * A máquina de estados, pura:
 * - triar (escolher a área) vale enquanto não virou tarefa;
 * - converter em tarefa pede a área, e só acontece uma vez;
 * - encerrar vale para qualquer solicitação aberta; recusar pede o motivo, e atender pede a
 *   resposta dada a quem pediu.
 */
export function applyRequestAction(
  request: { status: string; areaSlug: string | null; queueItemId: string | null },
  action: RequestAction,
): RequestTransition {
  if (!isOpenRequest(request.status)) {
    return refuse('SOLICITACAO_FECHADA', 'A solicitação já foi encerrada.');
  }
  switch (action.type) {
    case 'triar':
      if (request.queueItemId) {
        return refuse(
          'JA_VIROU_TAREFA',
          'A solicitação já virou tarefa: mude a área pela tarefa, na fila.',
        );
      }
      return { ok: true, status: 'triada' };
    case 'converter':
      if (request.queueItemId) {
        return refuse('JA_VIROU_TAREFA', 'A solicitação já virou tarefa.');
      }
      if (!request.areaSlug) {
        return refuse('SEM_AREA', 'Faça a triagem antes: escolha a área que vai atender.');
      }
      return { ok: true, status: 'em_atendimento' };
    case 'encerrar':
      if (!action.note) {
        return refuse(
          'RESPOSTA_OBRIGATORIA',
          action.outcome === 'recusada'
            ? 'Diga por que a solicitação foi recusada.'
            : 'Registre a resposta dada a quem pediu.',
        );
      }
      return { ok: true, status: action.outcome };
  }
}
