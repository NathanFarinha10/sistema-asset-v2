import { z } from 'zod';

/**
 * Novos Ativos na tela (funções puras): o ativo aberto na URL (o quadro é um só, sem abas por
 * tipo de ativo), e os critérios que dependem do que se digita ao mover.
 */

export interface ProspectState {
  prospectId: string | null;
}

/** Só o `ativo` conta: um `?esteira=` de link antigo é ignorado. */
export function parseProspectState(params: Pick<URLSearchParams, 'get'>): ProspectState {
  const id = z.uuid().safeParse(params.get('ativo'));
  return { prospectId: id.success ? id.data : null };
}

export function withProspectState(
  current: URLSearchParams,
  change: Partial<ProspectState>
): URLSearchParams {
  const next = new URLSearchParams(current);
  next.delete('esteira');
  if (change.prospectId !== undefined) {
    if (change.prospectId) next.set('ativo', change.prospectId);
    else next.delete('ativo');
  }
  return next;
}

export const CHECK_LABELS: Record<'pendente' | 'feito' | 'nao_se_aplica', string> = {
  pendente: 'Pendente',
  feito: 'Feito',
  nao_se_aplica: 'Não se aplica',
};

/**
 * Os critérios da etapa escolhida. A recomendação se digita ao mover, então ela entra pelo que
 * está escrito no formulário.
 */
export function prospectPendingCriteria(
  criteria: { etapa: string; itens: { id: string; nome: string; cumprido: boolean }[] }[],
  stage: string,
  won: string,
  recommendation: string
) {
  const items = criteria.find((c) => c.etapa === stage)?.itens ?? [];
  if (stage !== won) return items;
  return [
    ...items,
    {
      id: 'recomendacao',
      nome: 'Recomendação escrita',
      cumprido: recommendation.trim().length >= 3,
    },
  ];
}
