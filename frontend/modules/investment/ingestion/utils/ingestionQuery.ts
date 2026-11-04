import { z } from 'zod';

import { FILE_FILTERS, type FileFilter } from '../types/ingestion.types';

/**
 * Estado da Ingestão na URL: `?busca=`, `?filtro=`, `?arquivo=` (painel do arquivo),
 * `?carteira=` (linhas da carteira) e `?envio=1` (fluxo "Enviar arquivo").
 */
export interface IngestionState {
  search: string;
  filter: FileFilter | 'todos';
  fileId: string | null;
  positionId: string | null;
  sending: boolean;
}

const filterSchema = z.enum(['todos', ...FILE_FILTERS]);
const uuidSchema = z.uuid();

/** Valor inválido na URL é ignorado, nunca erro na tela. */
export function parseIngestionState(params: Pick<URLSearchParams, 'get'>): IngestionState {
  const filter = filterSchema.safeParse(params.get('filtro'));
  const fileId = uuidSchema.safeParse(params.get('arquivo'));
  const positionId = uuidSchema.safeParse(params.get('carteira'));
  return {
    search: (params.get('busca') ?? '').trim().slice(0, 120),
    filter: filter.success ? filter.data : 'todos',
    fileId: fileId.success ? fileId.data : null,
    positionId: positionId.success ? positionId.data : null,
    sending: params.get('envio') === '1',
  };
}

export function withIngestionState(
  current: URLSearchParams,
  change: Partial<IngestionState>
): URLSearchParams {
  const next = new URLSearchParams(current);
  const set = (key: string, value: string | null) => {
    if (value === null || value === '') next.delete(key);
    else next.set(key, value);
  };
  if (change.search !== undefined) set('busca', change.search.trim());
  if (change.filter !== undefined) set('filtro', change.filter === 'todos' ? null : change.filter);
  if (change.fileId !== undefined) set('arquivo', change.fileId);
  if (change.positionId !== undefined) set('carteira', change.positionId);
  if (change.sending !== undefined) set('envio', change.sending ? '1' : null);
  return next;
}

export function toFilesApiQuery(state: IngestionState): URLSearchParams {
  const query = new URLSearchParams();
  if (state.search) query.set('busca', state.search);
  if (state.filter !== 'todos') query.set('filtro', state.filter);
  return query;
}

/** Tamanho do arquivo para leitura humana (2.982 bytes → "2,9 KB"). */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} KB`;
  return `${(kb / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`;
}

/** Data e hora de São Paulo para um instante ISO. */
export function formatInstant(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
