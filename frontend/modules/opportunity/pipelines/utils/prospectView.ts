import { z } from 'zod';

import { TRACKS, type Track } from '../schemas/prospect.schemas';

/**
 * Novos Ativos na tela (funções puras): a esteira e o ativo aberto na URL, e os critérios que
 * dependem do que se digita ao mover.
 */

export interface ProspectState {
  track: Track;
  prospectId: string | null;
}

export function parseProspectState(params: Pick<URLSearchParams, 'get'>): ProspectState {
  const track = z.enum(TRACKS).safeParse(params.get('esteira'));
  const id = z.uuid().safeParse(params.get('ativo'));
  return {
    track: track.success ? track.data : 'credito',
    prospectId: id.success ? id.data : null,
  };
}

export function withProspectState(
  current: URLSearchParams,
  change: Partial<ProspectState>
): URLSearchParams {
  const next = new URLSearchParams(current);
  if (change.track !== undefined) {
    if (change.track === 'credito') next.delete('esteira');
    else next.set('esteira', change.track);
    next.delete('ativo');
  }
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
