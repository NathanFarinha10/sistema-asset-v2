import { z } from 'zod';

import type { Area } from '../schemas/pipeline.schemas';

/**
 * Os funis na tela (funções puras): as abas de cada área, o estado da URL e a leitura de número
 * digitado. Investment Solutions e Fundos Discricionários têm o mesmo processo (pedido do
 * usuário de 17/11/2026); Relações com Investidores tem só o funil de investidores.
 */

export type PipelineTab = 'funil' | 'estruturacao';

const FUND_TABS: { id: PipelineTab; label: string }[] = [
  { id: 'funil', label: 'Funil de fundos' },
  { id: 'estruturacao', label: 'Estruturação' },
];

export const TABS_OF_AREA: Record<Area, { id: PipelineTab; label: string }[]> = {
  investment_solutions: FUND_TABS,
  discricionarios: FUND_TABS,
  investidores: [{ id: 'funil', label: 'Funil de investidores' }],
};

/** Os textos do funil, que mudam entre o de fundos e o de investidores. */
export const FUNNEL_COPY: Record<
  'fundos' | 'investidores',
  { item: string; newItem: string; title: string; person: string; product: string; amount: string }
> = {
  fundos: {
    item: 'oportunidade de fundo',
    newItem: 'Nova oportunidade de fundo',
    title: 'Fundo proposto',
    person: 'Cliente ou parceiro (opcional)',
    product: 'Tipo de fundo',
    amount: 'PL-alvo (R$)',
  },
  investidores: {
    item: 'oportunidade',
    newItem: 'Nova oportunidade',
    title: 'Título',
    person: 'Investidor (escritório ou pessoa física)',
    product: 'Produto ou mandato',
    amount: 'Valor esperado (R$)',
  },
};

export const funnelKind = (area: Area) => (area === 'investidores' ? 'investidores' : 'fundos');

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

/** Tamanho de arquivo legível: KB até 1 MB, MB acima. */
export const formatFileSize = (bytes: number) =>
  bytes >= 1_048_576
    ? `${(bytes / 1_048_576).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`
    : `${Math.max(1, Math.round(bytes / 1024)).toLocaleString('pt-BR')} KB`;

/**
 * Os critérios que faltam para a etapa escolhida, descontados os que se preenchem na hora de
 * mover (a data do comitê e quem aprovou, digitados no formulário).
 */
export function pendingCriteria(
  criteria: { etapa: string; itens: { id: string; nome: string; cumprido: boolean }[] }[],
  stage: string,
  typed: { committeeDate: string; approvedBy: string }
) {
  const items = criteria.find((c) => c.etapa === stage)?.itens ?? [];
  return items.map((i) => ({
    ...i,
    cumprido:
      i.id === 'comite'
        ? Boolean(typed.committeeDate)
        : i.id === 'aprovador'
          ? Boolean(typed.approvedBy.trim())
          : i.cumprido,
  }));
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
