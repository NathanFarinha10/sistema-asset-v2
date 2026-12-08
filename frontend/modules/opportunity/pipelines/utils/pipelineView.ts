import { z } from 'zod';

import { normalizeForSearch } from '@/shared/utils/search';

import type { Area } from '../schemas/pipeline.schemas';

/**
 * Os funis na tela (funções puras): as abas de cada área, o estado da URL e a leitura de número
 * digitado. Investment Solutions e Fundos Discricionários têm o mesmo processo (pedido do
 * usuário de 17/11/2026); Relações com Investidores tem só o funil de investidores.
 */

export type PipelineTab = 'funil' | 'estruturacao';

const FUND_TABS: { id: PipelineTab; label: string }[] = [
  { id: 'funil', label: 'Funil de Fundos' },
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
  {
    item: string;
    newItem: string;
    title: string;
    person: string;
    product: string;
    amount: string;
    closeDate: string;
    notes: string;
  }
> = {
  fundos: {
    item: 'oportunidade de fundo',
    newItem: 'Nova oportunidade de fundo',
    title: 'Nome da Oportunidade',
    person: 'Cliente ou parceiro',
    product: 'Tipo de fundo',
    amount: 'PL-alvo (R$)',
    closeDate: 'Previsão de Início',
    notes: 'Observações e Descrição da Estrutura do Fundo',
  },
  investidores: {
    item: 'oportunidade',
    newItem: 'Nova oportunidade',
    title: 'Título',
    person: 'Investidor (escritório ou pessoa física)',
    product: 'Produto ou mandato',
    amount: 'Valor esperado (R$)',
    closeDate: 'Previsão',
    notes: 'Observações',
  },
};

/** O valor do seletor "Eu" do Responsável; qualquer outro valor é o slug de uma fila. */
export const OWNER_SELF = 'eu';

/**
 * Para onde vai o Responsável escolhido na oportunidade de fundo: "Eu" fica com quem cria e não
 * manda nada; uma fila manda o slug da área, e a API abre o item em Atividades.
 */
export const queueOfOwner = (owner: string): string | null =>
  owner === OWNER_SELF || !owner ? null : owner;

/** Quem responde, em texto: o nome, ou a fila enquanto ninguém puxou. */
export function ownerText(owner: string | null, queue: string | null): string | null {
  if (owner) return queue ? `${owner} (fila ${queue})` : owner;
  return queue ? `Fila ${queue}` : null;
}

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
 * Os critérios que faltam para a etapa escolhida: o que a API manda para ir da etapa atual até ela
 * (informações que bloqueiam e aprovações). Voltar e reprovar não têm critério.
 */
export function pendingCriteria(
  criteria: { etapa: string; itens: { id: string; nome: string; cumprido: boolean }[] }[],
  stage: string
) {
  return criteria.find((c) => c.etapa === stage)?.itens ?? [];
}

/** A etapa tem aprovação ou checklist a mostrar? Sem eles, "Requisitos da etapa" nem aparece. */
export function hasStageRequirements(
  requirements: { etapa: string; aprovacoes: unknown[]; checklist: unknown[] }[],
  stage: string
) {
  const current = requirements.find((r) => r.etapa === stage);
  return Boolean(current && (current.aprovacoes.length > 0 || current.checklist.length > 0));
}

/**
 * A busca das listas (histórico de fundos, ativos aprovados e reprovados): sem acento nem
 * maiúsculas, e todas as palavras digitadas precisam aparecer em algum dos campos. Busca vazia
 * deixa tudo passar.
 */
export function matchesQuery(query: string, fields: (string | null | undefined)[]): boolean {
  const terms = normalizeForSearch(query).split(/\s+/).filter(Boolean);
  if (terms.length === 0) return true;
  const haystack = normalizeForSearch(fields.filter(Boolean).join(' '));
  return terms.every((term) => haystack.includes(term));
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
