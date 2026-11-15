import {
  assetCreateBodySchema,
  assetPreviewBodySchema,
  type AssetCreateBody,
  type AssetEntry,
  type AssetEvent,
  type AssetEventTypeId,
  type AssetPreviewBody,
} from '../schemas/assetEvents.schemas';

import { classLabel, parseDecimal } from './events';

/* ------------------------------------------------------------------ abas */

export type Tab = 'cota' | 'ativos';
export const TABS: Tab[] = ['cota', 'ativos'];
export const TAB_LABELS: Record<Tab, string> = {
  cota: 'Eventos de cota',
  ativos: 'Eventos de ativos',
};

/** Lê a aba da URL; valor desconhecido cai em "cota". */
export function parseTab(raw: string | null): Tab {
  return TABS.find((tab) => tab === raw) ?? 'cota';
}

/** Os parâmetros que só valem numa aba: trocar de aba limpa todos. */
export const TAB_PARAMS_RESET: Record<string, null> = {
  classe: null,
  tipo: null,
  situacao: null,
  evento: null,
};

/* ----------------------------------------------------------------- rótulos */

export type AssetSituation = 'launched' | 'annulled' | 'annul_pending';

/** Os campos que dizem se o evento foi anulado ou tem anulação pedida. */
export interface AnnulFields {
  anulado_em: string | null;
  pedido_de_anulacao_id?: string | null;
}

/** A situação do evento: anulado, anulação pedida (aguarda aprovação) ou lançado. */
export function assetSituation(event: AnnulFields): AssetSituation {
  if (event.anulado_em !== null) return 'annulled';
  if (event.pedido_de_anulacao_id) return 'annul_pending';
  return 'launched';
}

export const SITUATION_TEXT: Record<AssetSituation, string> = {
  launched: 'Lançado',
  annulled: 'Anulado',
  annul_pending: 'Anulação pedida',
};

/** O que a tela oferece: anular só para quem escreve, em evento lançado e sem pedido aberto. */
export function canAnnulAsset(event: AnnulFields, canWrite: boolean): boolean {
  return canWrite && assetSituation(event) === 'launched';
}

const ACCOUNT_LABELS: Record<string, string> = {
  ativo: 'Ativo',
  caixa: 'Caixa',
  a_receber: 'A receber',
};

/** O nome da conta de uma perna; conta desconhecida volta como veio. */
export function accountLabel(account: string): string {
  return ACCOUNT_LABELS[account] ?? account;
}

const ENTRY_TYPE_LABELS: Record<string, string> = {
  evento: 'Evento',
  liquidacao: 'Pagamento',
};

/** O tipo de um lançamento como a pessoa lê; tipo desconhecido volta como veio. */
export function entryTypeLabel(type: string): string {
  return ENTRY_TYPE_LABELS[type] ?? type;
}

/** O rótulo da primeira data: no vencimento, a data com é o vencimento. */
export function dataComLabel(type: AssetEventTypeId | ''): string {
  return type === 'vencimento' ? 'Vencimento' : 'Data com';
}

/** Quem pediu e quem aprovou, como a pessoa lê. */
export function assetOriginLabel(event: Pick<AssetEvent, 'pedido_por' | 'aprovado_por'>): string {
  const by = event.pedido_por ? `Pedido por ${event.pedido_por}` : 'Pedido';
  return event.aprovado_por ? `${by}, aprovado por ${event.aprovado_por}` : by;
}

/** "N pedido(s) de evento de ativo aguardando aprovação", no singular ou no plural. */
export function pendingRequestsText(count: number): string {
  return count === 1
    ? '1 pedido de evento de ativo aguardando aprovação.'
    : `${count} pedidos de evento de ativo aguardando aprovação.`;
}

/* ------------------------------------------------------------------ chaves */

export function assetOverviewKey(version: number): string {
  return `assets#${version}`;
}

/** Chave do recurso "detalhe do evento": leva a versão para recarregar depois de escrever. */
export function assetEventKey(id: string, version: number): string {
  return `asset:${id}#${version}`;
}

/** O id do evento dentro da chave; qualquer outra forma vira texto vazio. */
export function parseAssetEventKey(key: string): string {
  if (!key.startsWith('asset:')) return '';
  const end = key.lastIndexOf('#');
  return key.slice('asset:'.length, end < 0 ? undefined : end);
}

/* ---------------------------------------------------------------- lançamentos */

export interface BookEntries {
  classId: string;
  label: string;
  entries: AssetEntry[];
}

/** Agrupa os lançamentos por livro (fundo › classe), na ordem em que aparecem. */
export function groupByBook(entries: AssetEntry[]): BookEntries[] {
  const books = new Map<string, BookEntries>();
  for (const entry of entries) {
    const book = books.get(entry.classe_id) ?? {
      classId: entry.classe_id,
      label: classLabel(entry.fundo, entry.classe),
      entries: [],
    };
    book.entries.push(entry);
    books.set(entry.classe_id, book);
  }
  return [...books.values()];
}

/* -------------------------------------------------------------- formulário */

export interface AssetEventForm {
  instrumentId: string;
  type: AssetEventTypeId | '';
  dataCom: string;
  paymentDate: string;
  unitValue: string;
  note: string;
  reason: string;
}

export function emptyAssetForm(): AssetEventForm {
  return {
    instrumentId: '',
    type: '',
    dataCom: '',
    paymentDate: '',
    unitValue: '',
    note: '',
    reason: '',
  };
}

export type AssetBuildResult<T> = { ok: true; body: T } | { ok: false; message: string };

function previewFields(form: AssetEventForm) {
  return {
    instrumento_id: form.instrumentId,
    tipo: form.type === '' ? undefined : form.type,
    data_com: form.dataCom,
    data_pagamento: form.paymentDate,
    valor_por_unidade: parseDecimal(form.unitValue) ?? Number.NaN,
  };
}

interface FormIssue {
  path: PropertyKey[];
  message: string;
}

/** Texto do primeiro problema de um parse do Zod; o valor ilegível ganha a mensagem própria. */
function firstProblem(form: AssetEventForm, issue: FormIssue | undefined): string {
  if (issue?.path[0] === 'valor_por_unidade' && parseDecimal(form.unitValue) === null) {
    return 'Informe o valor por unidade, em número.';
  }
  return issue?.message ?? 'Confira os campos.';
}

/** Monta o corpo da conferência a partir do formulário, ou devolve a mensagem do problema. */
export function buildAssetPreviewBody(form: AssetEventForm): AssetBuildResult<AssetPreviewBody> {
  const parsed = assetPreviewBodySchema.safeParse(previewFields(form));
  if (parsed.success) return { ok: true, body: parsed.data };
  return { ok: false, message: firstProblem(form, parsed.error.issues[0]) };
}

/** Monta o corpo do pedido de lançamento; a nota vazia não vai. */
export function buildAssetCreateBody(form: AssetEventForm): AssetBuildResult<AssetCreateBody> {
  const note = form.note.trim();
  const parsed = assetCreateBodySchema.safeParse({
    ...previewFields(form),
    ...(note ? { nota: note } : {}),
    motivo: form.reason,
  });
  if (parsed.success) return { ok: true, body: parsed.data };
  return { ok: false, message: firstProblem(form, parsed.error.issues[0]) };
}

/** A conferência vale só para o ativo, o tipo, as datas e o valor com que foi feita. */
export function assetPreviewKey(form: AssetEventForm): string {
  const parts = [form.instrumentId, form.type, form.dataCom, form.paymentDate];
  return `${parts.join('|')}|${form.unitValue.trim()}`;
}
