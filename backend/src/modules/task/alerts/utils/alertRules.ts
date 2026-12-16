/**
 * Regras puras dos alertas do sino (27/11/2026). Sem banco: é o que os testes cobrem.
 *
 * O alerta não é um registro: é uma leitura do que está em aberto e é da pessoa (dela ou criado
 * por ela). Resolveu a tarefa, decidiu o pedido, cumpriu o evento: o alerta some sozinho. O
 * "lido" é conveniência de cada navegador e fica na tela, não aqui. A exceção é o lembrete de
 * tarefa (16/12/2026): a regra e o que a pessoa fez com ela (ler, adiar, dispensar) ficam no
 * servidor, mas o alerta continua sendo calculado na leitura, sem agendador.
 */

export type AlertKind = 'tarefa' | 'evento' | 'aprovacao' | 'lembrete';

/** Por que o alerta existe. A tela mostra o texto; o código serve para filtrar e testar. */
export type AlertReason =
  'atrasada' | 'vence_hoje' | 'vence_em_breve' | 'aguarda_voce' | 'pedido_decidido' | 'lembrete';

export type AlertSeverity = 'alta' | 'media' | 'baixa';

export interface Alert {
  /** Estável enquanto o motivo é o mesmo; muda quando o estado muda (volta a ser novo). */
  id: string;
  tipo: AlertKind;
  motivo: AlertReason;
  gravidade: AlertSeverity;
  titulo: string;
  detalhe: string;
  /** Rota da tela onde se resolve. */
  link: string;
  /** Prazo `AAAA-MM-DD`, quando há. */
  prazo: string | null;
  /** O instante que ordena e idade o alerta (ISO). */
  em: string;
  /** Só no lembrete: o id da regra, para adiar, dispensar e marcar como lido. */
  lembrete?: string;
  /** Só no lembrete: a pessoa já leu o aviso. */
  lido?: boolean;
}

const SEVERITY_ORDER: Record<AlertSeverity, number> = { alta: 0, media: 1, baixa: 2 };

/** `2026-11-27` → `27/11`. */
const shortDate = (day: string): string => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

type DueState = 'atrasada' | 'vence_hoje' | 'vence_em_breve';

/**
 * Onde o prazo está em relação a hoje; `null` quando não há prazo ou ainda está longe.
 * `soonLimit` é o último dia que ainda conta como "em breve" (hoje mais alguns dias úteis).
 */
export function dueState(
  dueDate: string | null,
  today: string,
  soonLimit: string,
): DueState | null {
  if (!dueDate) return null;
  if (dueDate < today) return 'atrasada';
  if (dueDate === today) return 'vence_hoje';
  return dueDate <= soonLimit ? 'vence_em_breve' : null;
}

const SEVERITY_BY_STATE: Record<DueState, AlertSeverity> = {
  atrasada: 'alta',
  vence_hoje: 'alta',
  vence_em_breve: 'baixa',
};

const dueText = (state: DueState, dueDate: string): string =>
  state === 'atrasada'
    ? `Venceu em ${shortDate(dueDate)}`
    : state === 'vence_hoje'
      ? 'Vence hoje'
      : `Vence em ${shortDate(dueDate)}`;

const OPEN_TASK_STATUSES = ['OPEN', 'IN_PROGRESS', 'WAITING'];

export interface TaskRow {
  id: string;
  origin: string;
  title: string;
  status: string;
  assigneeId: string | null;
  createdBy: string | null;
  /** `AAAA-MM-DD`. */
  dueDate: string | null;
  createdAt: Date;
}

/**
 * A tarefa (ou o vencimento da Agenda, que vira tarefa na fila) que está com a pessoa ou foi
 * criada por ela, aberta e com o prazo vencido, hoje ou chegando.
 */
export function taskAlert(
  row: TaskRow,
  userId: string,
  today: string,
  soonLimit: string,
): Alert | null {
  if (!OPEN_TASK_STATUSES.includes(row.status)) return null;
  const mine = row.assigneeId === userId;
  // "Criado por você" só vale para a tarefa que a pessoa fez à mão. A pendência que a ingestão ou
  // o cadastro abre leva o nome de quem carregou o arquivo, mas não é escolha dele: só avisa
  // quando estiver com ele.
  const createdByHand = row.origin === 'pessoa' && row.createdBy === userId;
  if (!mine && !createdByHand) return null;
  const state = dueState(row.dueDate, today, soonLimit);
  if (!state || !row.dueDate) return null;
  const isEvent = row.origin === 'agenda';
  const who = mine ? (isEvent ? 'Com você' : 'Sua tarefa') : 'Criada por você';
  return {
    id: `item:${row.id}:${state}`,
    tipo: isEvent ? 'evento' : 'tarefa',
    motivo: state,
    gravidade: SEVERITY_BY_STATE[state],
    titulo: row.title,
    detalhe: `${dueText(state, row.dueDate)} · ${who}`,
    link: `/atividades?item=${row.id}`,
    prazo: row.dueDate,
    em: row.createdAt.toISOString(),
  };
}

export interface ReminderRow {
  id: string;
  itemId: string;
  itemTitle: string;
  /** Prazo da tarefa, `AAAA-MM-DD`. */
  dueDate: string | null;
  /** A regra em uma frase ("2 dias úteis antes do prazo"). */
  summary: string;
  note: string | null;
  /** O dia em que o aviso passou a valer, `AAAA-MM-DD`. */
  triggerDay: string;
  read: boolean;
}

/**
 * O lembrete que o responsável pediu para a tarefa e que já vale (a regra de visibilidade
 * está em `shared/domain/reminders`). Quem chamou já separou o que a pessoa dispensou ou adiou.
 */
export function reminderAlert(row: ReminderRow, today: string): Alert {
  const when = row.dueDate
    ? row.dueDate < today
      ? `Venceu em ${shortDate(row.dueDate)}`
      : row.dueDate === today
        ? 'Vence hoje'
        : `Vence em ${shortDate(row.dueDate)}`
    : 'Sem prazo';
  return {
    id: `lembrete:${row.id}`,
    tipo: 'lembrete',
    motivo: 'lembrete',
    gravidade: row.dueDate && row.dueDate <= today ? 'alta' : 'media',
    titulo: row.itemTitle,
    detalhe: `Lembrete: ${row.note ?? row.summary} · ${when}`,
    link: `/atividades?item=${row.itemId}`,
    prazo: row.dueDate,
    // Ordena pelo dia em que o aviso passou a valer, não pela criação da regra.
    em: `${row.triggerDay}T00:00:00.000Z`,
    lembrete: row.id,
    lido: row.read,
  };
}

export interface OccurrenceRow {
  id: string;
  seriesTitle: string;
  status: string;
  /** `AAAA-MM-DD`. */
  dueDate: string;
  createdAt: Date;
}

/**
 * O vencimento de um evento da Agenda criado pela pessoa, que ainda não foi cumprido nem
 * cancelado. (Quando ele já virou tarefa da pessoa, o alerta da tarefa cobre.)
 */
export function occurrenceAlert(
  row: OccurrenceRow,
  today: string,
  soonLimit: string,
): Alert | null {
  if (row.status !== 'pendente') return null;
  const state = dueState(row.dueDate, today, soonLimit);
  if (!state) return null;
  return {
    id: `evento:${row.id}:${state}`,
    tipo: 'evento',
    motivo: state,
    gravidade: SEVERITY_BY_STATE[state],
    titulo: row.seriesTitle,
    detalhe: `${dueText(state, row.dueDate)} · Evento criado por você`,
    link: `/atividades/agenda?mes=${row.dueDate.slice(0, 7)}&ocorrencia=${row.id}`,
    prazo: row.dueDate,
    em: row.createdAt.toISOString(),
  };
}

export interface PendingApprovalRow {
  id: string;
  kindLabel: string;
  subjectLabel: string;
  requestedByName: string | null;
  requestedAt: Date;
}

/** O pedido que espera a decisão da pessoa (ela pode decidir e não foi quem pediu). */
export function pendingApprovalAlert(row: PendingApprovalRow): Alert {
  return {
    id: `aprovacao:${row.id}`,
    tipo: 'aprovacao',
    motivo: 'aguarda_voce',
    gravidade: 'media',
    titulo: `${row.kindLabel}: ${row.subjectLabel}`,
    detalhe: `Aguardando a sua aprovação${row.requestedByName ? ` · pedido por ${row.requestedByName}` : ''}`,
    link: `/atividades/aprovacoes?id=${row.id}`,
    prazo: null,
    em: row.requestedAt.toISOString(),
  };
}

export interface DecidedApprovalRow {
  id: string;
  kindLabel: string;
  subjectLabel: string;
  status: string;
  decidedByName: string | null;
  decidedAt: Date;
}

const DECISION_TEXT: Record<string, string> = {
  aprovado: 'aprovado',
  devolvido: 'devolvido',
  cancelado: 'cancelado',
};

/** O pedido que a pessoa abriu e outra pessoa decidiu (aprovou ou devolveu). */
export function decidedApprovalAlert(row: DecidedApprovalRow): Alert | null {
  const text = DECISION_TEXT[row.status];
  if (!text) return null;
  return {
    id: `pedido:${row.id}:${row.status}`,
    tipo: 'aprovacao',
    motivo: 'pedido_decidido',
    // Devolvido pede ação de quem pediu; aprovado é só aviso.
    gravidade: row.status === 'devolvido' ? 'media' : 'baixa',
    titulo: `${row.kindLabel}: ${row.subjectLabel}`,
    detalhe: `Seu pedido foi ${text}${row.decidedByName ? ` por ${row.decidedByName}` : ''}`,
    link: `/atividades/aprovacoes?id=${row.id}`,
    prazo: null,
    em: row.decidedAt.toISOString(),
  };
}

/** Do mais grave ao menos; no empate, o prazo mais próximo e depois o mais recente. */
export function sortAlerts(alerts: readonly Alert[]): Alert[] {
  return [...alerts].sort(
    (a, b) =>
      SEVERITY_ORDER[a.gravidade] - SEVERITY_ORDER[b.gravidade] ||
      (a.prazo ?? '9999-12-31').localeCompare(b.prazo ?? '9999-12-31') ||
      b.em.localeCompare(a.em),
  );
}
