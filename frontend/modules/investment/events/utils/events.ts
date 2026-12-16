import type { DataStatus } from '@/shared/components/ui/StatusSeal';
import { EMPTY_VALUE } from '@/shared/utils/format';

import {
  createBodySchema,
  editBodySchema,
  type CreateBody,
  type EditBody,
  type EventsMetric,
  type EventTypeId,
  type PreviewLine,
  type QuotaEvent,
} from '../schemas/events.schemas';

export const ROUTE = '/operacao/backoffice/eventos';
export const APPROVALS_ROUTE = '/atividades/aprovacoes';

/** "Fundo › Subclasse". */
export function classLabel(fund: string | null, className: string | null): string {
  return [fund, className].filter((part): part is string => Boolean(part)).join(' › ');
}

const SEAL_BY_NAME: Record<string, DataStatus> = {
  oficial: 'official',
  gerencial: 'managerial',
  estimado: 'estimated',
  manual: 'manual',
  quebra: 'break',
};

/** Selo do catálogo de métricas (texto da API) para o selo da tela; desconhecido vira nulo. */
export function sealFor(name: string): DataStatus | null {
  return SEAL_BY_NAME[name.trim().toLowerCase()] ?? null;
}

/** O selo de uma métrica do catálogo; sem a métrica, o selo padrão informado. */
export function metricSeal(
  metrics: EventsMetric[],
  metricId: string,
  fallback: DataStatus
): DataStatus {
  const metric = metrics.find((item) => item.id === metricId);
  return (metric ? sealFor(metric.selo) : null) ?? fallback;
}

/** Número com até 8 casas, sem zeros à direita: "1.234,5678". */
export function formatPrecise(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return EMPTY_VALUE;
  return value.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 8 });
}

/** Data e hora de um instante ISO, no fuso de São Paulo. */
export function formatInstant(iso: string | null): string {
  if (!iso) return EMPTY_VALUE;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return EMPTY_VALUE;
  return date.toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/* ------------------------------------------------------------------ URL */

export type TypeFilter = 'todos' | EventTypeId;
export const TYPE_FILTERS: TypeFilter[] = ['todos', 'amortizacao', 'rendimento', 'grupamento'];
export const TYPE_FILTER_LABELS: Record<TypeFilter, string> = {
  todos: 'Todos',
  amortizacao: 'Amortização',
  rendimento: 'Rendimento',
  grupamento: 'Grupamento',
};

export type Situation = 'vigentes' | 'anulados';
export const SITUATIONS: Situation[] = ['vigentes', 'anulados'];
export const SITUATION_LABELS: Record<Situation, string> = {
  vigentes: 'Ativos',
  anulados: 'Anulados',
};

/** O nome de um tipo de evento; id desconhecido volta como veio. */
export function eventTypeName(type: string): string {
  const known = TYPE_FILTERS.find((item) => item === type);
  return known ? TYPE_FILTER_LABELS[known] : type;
}

/** Lê o tipo da URL; valor desconhecido cai em "todos". */
export function parseTypeFilter(raw: string | null): TypeFilter {
  return TYPE_FILTERS.find((type) => type === raw) ?? 'todos';
}

/** Lê a situação da URL; valor desconhecido cai em "vigentes". */
export function parseSituation(raw: string | null): Situation {
  return SITUATIONS.find((situation) => situation === raw) ?? 'vigentes';
}

/** Aplica mudanças a uma query: valor vazio ou nulo remove o parâmetro. Devolve o texto. */
export function updateQuery(search: string, change: Record<string, string | null>): string {
  const next = new URLSearchParams(search);
  for (const [key, value] of Object.entries(change)) {
    if (value) next.set(key, value);
    else next.delete(key);
  }
  return next.toString();
}

/** Endereço da página com a query alterada. */
export function hrefWith(
  pathname: string,
  search: string,
  change: Record<string, string | null>
): string {
  const text = updateQuery(search, change);
  return text ? `${pathname}?${text}` : pathname;
}

/** Chave do recurso "detalhe da subclasse": leva a versão para recarregar depois de escrever. */
export function classKey(classId: string, version: number): string {
  return `class:${classId}#${version}`;
}

/** O id da subclasse dentro da chave; qualquer outra forma vira texto vazio. */
export function parseClassKey(key: string): string {
  if (!key.startsWith('class:')) return '';
  const end = key.lastIndexOf('#');
  return key.slice('class:'.length, end < 0 ? undefined : end);
}

/* --------------------------------------------------------------- eventos */

export function isAnnulled(event: QuotaEvent): boolean {
  return event.anulado_em !== null;
}

/** Eventos de um tipo e situação; o tipo "todos" não filtra. */
export function filterEvents(
  events: QuotaEvent[],
  type: TypeFilter,
  situation: Situation
): QuotaEvent[] {
  const wantAnnulled = situation === 'anulados';
  return events.filter((event) => {
    if (type !== 'todos' && event.tipo !== type) return false;
    return isAnnulled(event) === wantAnnulled;
  });
}

/** Quem lançou e quem aprovou, como a pessoa lê. */
export function originLabel(
  event: Pick<QuotaEvent, 'origem' | 'origem_no_sistema_anterior' | 'pedido_por' | 'aprovado_por'>
): string {
  if (event.origem === 'sistema_anterior') {
    if (event.origem_no_sistema_anterior === 'manual') {
      return event.pedido_por
        ? `Sistema anterior · colado à mão por ${event.pedido_por}`
        : 'Sistema anterior · colado à mão';
    }
    if (event.origem_no_sistema_anterior === 'memoria') {
      return 'Sistema anterior · memória de cálculo';
    }
    return 'Sistema anterior';
  }
  const by = event.pedido_por ? `Lançado aqui por ${event.pedido_por}` : 'Lançado aqui';
  return event.aprovado_por ? `${by}, aprovado por ${event.aprovado_por}` : by;
}

/** O fator como razão: 20 → "20:1 (grupamento)"; 0,25 → "1:4 (desdobramento)". */
export function factorLabel(factor: number | null): string {
  if (factor === null || !Number.isFinite(factor) || factor <= 0) return EMPTY_VALUE;
  if (factor >= 1) return `${formatPrecise(factor)}:1 (grupamento)`;
  return `1:${formatPrecise(1 / factor)} (desdobramento)`;
}

export type AnnulState = 'annulled' | 'pending' | 'can' | 'none';

/** O que a linha oferece: anular só para quem escreve, em evento vigente e sem pedido aberto. */
export function annulState(event: QuotaEvent, canWrite: boolean): AnnulState {
  if (isAnnulled(event)) return 'annulled';
  if (event.pedido_de_anulacao_id !== null) return 'pending';
  return canWrite ? 'can' : 'none';
}

/* ------------------------------------------------------------- formulário */

/** O que o modal de evento abre já preenchido. */
export interface NewEventInitial {
  classId: string;
  type: EventTypeId | '';
  date: string;
  totalValue: string;
  perQuota: string;
  factor: string;
}

export type EntryMode = 'single' | 'list';

export interface EventForm extends NewEventInitial {
  mode: EntryMode;
  listText: string;
  note: string;
  reason: string;
}

/** Número para o campo de texto: vírgula decimal, sem separador de milhar. */
export function numberToInput(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '';
  return value.toLocaleString('pt-BR', { useGrouping: false, maximumFractionDigits: 8 });
}

/**
 * Lê um número digitado: "1.234,56" (brasileiro) ou "1234.56" (ponto decimal). Texto vazio ou
 * que não é número vira nulo.
 */
export function parseDecimal(text: string): number | null {
  const clean = text.replace(/R\$|\s/g, '');
  if (clean === '') return null;
  const normalized = clean.includes(',') ? clean.replace(/\./g, '').replace(',', '.') : clean;
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return null;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

export function emptyInitial(classId: string): NewEventInitial {
  return { classId, type: '', date: '', totalValue: '', perQuota: '', factor: '' };
}

export function initialForm(initial: NewEventInitial): EventForm {
  return { ...initial, mode: 'single', listText: '', note: '', reason: '' };
}

/** O formulário de edição: abre com os dados atuais do evento. */
export interface EditForm {
  date: string;
  totalValue: string;
  perQuota: string;
  factor: string;
  note: string;
  reason: string;
}

export function editFormFor(event: QuotaEvent): EditForm {
  return {
    date: event.data,
    totalValue: numberToInput(event.valor_total),
    perQuota: numberToInput(event.valor_por_cota),
    factor: numberToInput(event.fator),
    note: event.nota ?? '',
    reason: '',
  };
}

export type BuildEditResult = { ok: true; body: EditBody } | { ok: false; message: string };

/**
 * Monta o corpo de `PUT /quota/:id` só com o que mudou: campo igual ao atual não vai. No evento de
 * valor, vai o campo que a pessoa mexeu (total ou por cota); a API recalcula o outro.
 */
export function buildEditBody(event: QuotaEvent, form: EditForm): BuildEditResult {
  const initial = editFormFor(event);
  const body: Record<string, unknown> = {};

  if (!ISO_DATE.test(form.date)) return fail('Informe a data do evento.');
  if (form.date !== initial.date) body.data = form.date;

  if (event.tipo === 'grupamento') {
    const factor = parseDecimal(form.factor);
    if (factor === null) return fail('Informe o fator do grupamento.');
    if (form.factor.trim() !== initial.factor) body.fator = factor;
  } else {
    const total = parseDecimal(form.totalValue);
    const perQuota = parseDecimal(form.perQuota);
    if (total === null && perQuota === null) {
      return fail('Informe o valor total ou o valor por cota.');
    }
    if (form.totalValue.trim() !== initial.totalValue && total !== null) body.valor_total = total;
    if (form.perQuota.trim() !== initial.perQuota && perQuota !== null) {
      body.valor_por_cota = perQuota;
    }
  }

  const note = form.note.trim();
  if (note !== initial.note.trim()) body.nota = note === '' ? null : note;

  if (Object.keys(body).length === 0) return fail('Mude algum dado do evento antes de enviar.');

  const parsed = editBodySchema.safeParse({ ...body, motivo: form.reason });
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Confira os campos.');
  return { ok: true, body: parsed.data };
}

export type BuildResult =
  { ok: true; body: CreateBody; skipped: number } | { ok: false; message: string };

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const fail = (message: string): BuildResult => ({ ok: false, message });

/**
 * Monta o corpo de `POST /quota` a partir do formulário e, na lista colada, das linhas
 * conferidas (só as sem problema seguem). Devolve a mensagem do primeiro problema.
 */
export function buildCreateBody(form: EventForm, lines: PreviewLine[] | null): BuildResult {
  if (!form.classId) return fail('Escolha a subclasse.');
  if (form.type === '') return fail('Escolha o tipo do evento.');

  let events: Record<string, unknown>[];
  let skipped = 0;

  if (form.type === 'grupamento') {
    if (!ISO_DATE.test(form.date)) return fail('Informe a data do evento.');
    const factor = parseDecimal(form.factor);
    if (factor === null) return fail('Informe o fator do grupamento.');
    events = [{ data: form.date, fator: factor }];
  } else if (form.mode === 'list') {
    if (lines === null) return fail('Confira a lista antes de enviar.');
    const valid = lines.filter((line) => line.problema === null);
    if (valid.length === 0) return fail('Nenhuma linha da lista está pronta para enviar.');
    skipped = lines.length - valid.length;
    events = valid.map((line) => ({ data: line.data, valor_por_cota: line.valor_por_cota }));
  } else {
    if (!ISO_DATE.test(form.date)) return fail('Informe a data do evento.');
    const total = parseDecimal(form.totalValue);
    const perQuota = parseDecimal(form.perQuota);
    if (form.totalValue.trim() !== '' && total === null) {
      return fail('O valor total não é um número.');
    }
    if (form.perQuota.trim() !== '' && perQuota === null) {
      return fail('O valor por cota não é um número.');
    }
    if (total === null && perQuota === null) {
      return fail('Informe o valor total ou o valor por cota.');
    }
    events = [
      {
        data: form.date,
        ...(total !== null ? { valor_total: total } : {}),
        ...(perQuota !== null ? { valor_por_cota: perQuota } : {}),
      },
    ];
  }

  const note = form.note.trim();
  const parsed = createBodySchema.safeParse({
    classe_id: form.classId,
    tipo: form.type,
    eventos: events,
    ...(note ? { nota: note } : {}),
    motivo: form.reason,
  });
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Confira os campos.');
  return { ok: true, body: parsed.data, skipped };
}

/** Frase da conferência da lista colada. */
export function previewSummary(lines: PreviewLine[], errors: number): string {
  const ready = lines.filter((line) => line.problema === null).length;
  const left = lines.length - ready;
  const parts = [`${ready} ${ready === 1 ? 'linha pronta' : 'linhas prontas'} para enviar`];
  if (left > 0) parts.push(`${left} ${left === 1 ? 'ficou' : 'ficaram'} de fora por problema`);
  if (errors > 0) parts.push(`${errors} ${errors === 1 ? 'não foi lida' : 'não foram lidas'}`);
  return `${parts.join('; ')}.`;
}

/* ------------------------------------------------------------------ série */

export const TABLE_RECENT = 60;
export const TABLE_MAX = 400;

/** As linhas da tabela da série, da mais nova à mais antiga: 60 por padrão, no máximo 400. */
export function seriesTableRows<T>(
  series: T[],
  showAll: boolean
): { rows: T[]; total: number; truncated: boolean } {
  const limit = showAll ? TABLE_MAX : TABLE_RECENT;
  const rows = series.slice(-limit).reverse();
  return { rows, total: series.length, truncated: series.length > rows.length };
}
