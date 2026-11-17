import { z } from 'zod';

import type { Area } from '../schemas/pipeline.schemas';

/**
 * Os funis na tela (funções puras): as abas de cada área, o estado da URL e a leitura de número
 * digitado. Investment Solutions acompanha os fundos que opera; Fundos Discricionários, a
 * captação contra a meta.
 */

export type PipelineTab = 'funil' | 'estruturacao' | 'operacionalizados' | 'metas';

export const TABS_OF_AREA: Record<Area, { id: PipelineTab; label: string }[]> = {
  investment_solutions: [
    { id: 'funil', label: 'Funil' },
    { id: 'estruturacao', label: 'Estruturação' },
    { id: 'operacionalizados', label: 'Operacionalizados' },
  ],
  discricionarios: [
    { id: 'funil', label: 'Funil' },
    { id: 'estruturacao', label: 'Estruturação' },
    { id: 'metas', label: 'Metas de captação' },
  ],
};

export interface PipelineState {
  tab: PipelineTab;
  opportunityId: string | null;
  structuringId: string | null;
}

export function parsePipelineState(
  area: Area,
  params: Pick<URLSearchParams, 'get'>
): PipelineState {
  const tabs = TABS_OF_AREA[area].map((t) => t.id);
  const tab = params.get('aba');
  const id = (key: string) => {
    const parsed = z.uuid().safeParse(params.get(key));
    return parsed.success ? parsed.data : null;
  };
  return {
    tab: tabs.find((t) => t === tab) ?? 'funil',
    opportunityId: id('oportunidade'),
    structuringId: id('estruturacao'),
  };
}

export function withPipelineState(
  current: URLSearchParams,
  change: Partial<PipelineState>
): URLSearchParams {
  const next = new URLSearchParams(current);
  const set = (key: string, value: string | null) => {
    if (value) next.set(key, value);
    else next.delete(key);
  };
  if (change.tab !== undefined) {
    set('aba', change.tab === 'funil' ? null : change.tab);
    next.delete('oportunidade');
    next.delete('estruturacao');
  }
  if (change.opportunityId !== undefined) set('oportunidade', change.opportunityId);
  if (change.structuringId !== undefined) set('estruturacao', change.structuringId);
  return next;
}

/** Número digitado em pt-BR ("1.500.000,50"); vazio é `null`; texto inválido também. */
export function parseAmount(text: string): number | null {
  const t = text.trim();
  if (!t) return null;
  const normalized = t.includes(',')
    ? t.replace(/\./g, '').replace(',', '.')
    : /^\d{1,3}(\.\d{3})+$/.test(t)
      ? t.replace(/\./g, '')
      : t;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}
