import { PENDENCY_KINDS, type PendencyKind } from '../types/dataPendency.types';

/**
 * Onde se resolve uma pendência de dado (a ação "Abrir onde se resolve"). Puro. O papel do
 * arquivo sem cadastro abre direto o "Novo instrumento", preenchido com a linha da carteira
 * (pedido do usuário de 16/11/2026): o analista não precisa achar o passo a passo.
 */
export function pendencyLink(item: {
  id: string;
  kind: string;
  subjectId: string | null;
  details: unknown;
}): string | null {
  if (!(item.kind in PENDENCY_KINDS)) return null;
  const base = PENDENCY_KINDS[item.kind as PendencyKind].resolvedAt;
  if (item.kind !== 'linha_sem_par' || !item.subjectId) return base;
  const path = (item.details as { caminho?: unknown } | null)?.caminho;
  const line = typeof path === 'string' ? /linha\[(\d+)\]$/.exec(path)?.[1] : undefined;
  if (!line) return base;
  const query = new URLSearchParams({
    novo_da_carteira: item.subjectId,
    linha: line,
    pendencia: item.id,
  });
  return `${base}?${query.toString()}`;
}

/**
 * A oportunidade de fundo entregue a uma fila abre a oportunidade na página da área
 * (`details.rota`, gravada por quem abriu o item). Sem a rota, não há para onde levar.
 */
export function opportunityLink(details: unknown, opportunityId: string): string | null {
  const route = (details as { rota?: unknown } | null)?.rota;
  if (typeof route !== 'string' || !route.startsWith('/oportunidades/')) return null;
  return `${route}?${new URLSearchParams({ oportunidade: opportunityId }).toString()}`;
}

/**
 * A tarefa de captação abre o quadro de tarefas de Relações com Investidores (`details.rota`,
 * gravada por quem abriu o item). Sem a rota, não há para onde levar.
 */
export function relationLink(details: unknown): string | null {
  const route = (details as { rota?: unknown } | null)?.rota;
  return typeof route === 'string' && route.startsWith('/oportunidades/') ? route : null;
}

/**
 * A atividade da estruturação abre o fundo em estruturação na página da área que o toca
 * (`details.rota`, gravada por quem abriu o item). Sem a rota, não há para onde levar.
 */
export function structuringLink(details: unknown, structuringId: string): string | null {
  const route = (details as { rota?: unknown } | null)?.rota;
  if (typeof route !== 'string' || !route.startsWith('/oportunidades/')) return null;
  const query = new URLSearchParams({ aba: 'estruturacao', estruturacao: structuringId });
  return `${route}?${query.toString()}`;
}
