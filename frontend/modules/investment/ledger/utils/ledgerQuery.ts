import { z } from 'zod';

/**
 * Estado do Livro de transações na URL: `?classe=` (livro aberto), `?data=` e `?conhecido=`
 * (contexto bitemporal, ADR 0004), `?lancamento=` (painel do lançamento) e `?lancar=1`
 * (fluxo "Lançar").
 */
export interface LedgerState {
  classId: string | null;
  entryId: string | null;
  posting: boolean;
}

const uuid = z.uuid();

export function parseLedgerState(params: Pick<URLSearchParams, 'get'>): LedgerState {
  const classId = uuid.safeParse(params.get('classe'));
  const entryId = uuid.safeParse(params.get('lancamento'));
  return {
    classId: classId.success ? classId.data : null,
    entryId: entryId.success ? entryId.data : null,
    posting: params.get('lancar') === '1',
  };
}

export function withLedgerState(
  current: URLSearchParams,
  change: Partial<LedgerState>
): URLSearchParams {
  const next = new URLSearchParams(current);
  const set = (key: string, value: string | null) => {
    if (value === null || value === '') next.delete(key);
    else next.set(key, value);
  };
  if (change.classId !== undefined) set('classe', change.classId);
  if (change.entryId !== undefined) set('lancamento', change.entryId);
  if (change.posting !== undefined) set('lancar', change.posting ? '1' : null);
  return next;
}

/** O valor que o formulário digitou ("1.234,56" ou "1234.56") como número; vazio = NaN. */
export function parseDecimalInput(text: string): number {
  const clean = text.trim().replace(/\s/g, '');
  if (!clean) return Number.NaN;
  const normalized = clean.includes(',') ? clean.replace(/\./g, '').replace(',', '.') : clean;
  return /^-?\d+(\.\d+)?$/.test(normalized) ? Number(normalized) : Number.NaN;
}

/** D+n em dias úteis, sem feriados (sugestão; o backoffice confirma pela nota). */
export function addWeekdays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  let added = 0;
  while (added < days) {
    date.setUTCDate(date.getUTCDate() + 1);
    const weekday = date.getUTCDay();
    if (weekday !== 0 && weekday !== 6) added += 1;
  }
  return date.toISOString().slice(0, 10);
}
