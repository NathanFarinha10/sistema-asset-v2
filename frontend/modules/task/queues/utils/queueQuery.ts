import { z } from 'zod';

/**
 * Estado das telas da fila na URL: `?area=` (fila aberta), `?visao=` (abertos, na fila,
 * comigo, fechados), `?tipo=` (tipo de pendência) e `?item=` (painel do item).
 */
export interface QueueState {
  area: string | null;
  view: 'abertos' | 'na_fila' | 'comigo' | 'fechados';
  kind: string | null;
  itemId: string | null;
}

const viewSchema = z.enum(['abertos', 'na_fila', 'comigo', 'fechados']);
const slugSchema = z.string().regex(/^[a-z][a-z0-9-]{1,40}$/);
const kindSchema = z.string().regex(/^[a-z_]{3,60}$/);
const uuidSchema = z.uuid();

export function parseQueueState(
  params: Pick<URLSearchParams, 'get'>,
  defaultView: QueueState['view'] = 'abertos'
): QueueState {
  const view = viewSchema.safeParse(params.get('visao'));
  const area = slugSchema.safeParse(params.get('area'));
  const kind = kindSchema.safeParse(params.get('tipo'));
  const itemId = uuidSchema.safeParse(params.get('item'));
  return {
    area: area.success ? area.data : null,
    view: view.success ? view.data : defaultView,
    kind: kind.success ? kind.data : null,
    itemId: itemId.success ? itemId.data : null,
  };
}

export function withQueueState(
  current: URLSearchParams,
  change: Partial<QueueState>
): URLSearchParams {
  const next = new URLSearchParams(current);
  const set = (key: string, value: string | null) => {
    if (value === null || value === '') next.delete(key);
    else next.set(key, value);
  };
  if (change.area !== undefined) set('area', change.area);
  if (change.view !== undefined) set('visao', change.view);
  if (change.kind !== undefined) set('tipo', change.kind);
  if (change.itemId !== undefined) set('item', change.itemId);
  return next;
}

export function toItemsApiQuery(state: QueueState, pendenciesOnly: boolean): URLSearchParams {
  const query = new URLSearchParams({ visao: state.view });
  if (state.area) query.set('area', state.area);
  if (state.kind) query.set('tipo', state.kind);
  if (pendenciesOnly) query.set('pendencias', 'true');
  return query;
}

/** Quantos itens de cada tipo há na lista (para os filtros), do mais comum ao mais raro. */
export function countByKind(
  items: { tipo: string; titulo: string }[]
): { kind: string; label: string; count: number }[] {
  const counts = new Map<string, { label: string; count: number }>();
  for (const item of items) {
    const entry = counts.get(item.tipo) ?? { label: item.titulo, count: 0 };
    entry.count += 1;
    counts.set(item.tipo, entry);
  }
  return [...counts]
    .map(([kind, entry]) => ({ kind, ...entry }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'pt-BR'));
}
