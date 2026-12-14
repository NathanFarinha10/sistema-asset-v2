/**
 * O estado do quadro de boletas (Operação › Trading › Boletas) na URL: período, fundo e vínculo
 * com a esteira. Sem período, a API abre nos últimos 30 dias.
 */

export const LINK_FILTERS = [
  { id: 'todas', label: 'Todas' },
  { id: 'sem_operacao', label: 'Sem operação' },
  { id: 'ligada', label: 'Ligadas' },
  { id: 'fora_da_esteira', label: 'Fora da esteira' },
  { id: 'estornada', label: 'Estornadas' },
] as const;
export type LinkFilter = (typeof LINK_FILTERS)[number]['id'];

export interface BoardState {
  from: string;
  to: string;
  fundId: string;
  link: LinkFilter;
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

export function parseBoardState(params: URLSearchParams): BoardState {
  const link = params.get('vinculo');
  const from = params.get('de') ?? '';
  const to = params.get('ate') ?? '';
  return {
    from: ISO_DAY.test(from) ? from : '',
    to: ISO_DAY.test(to) ? to : '',
    fundId: params.get('fundo') ?? '',
    link: LINK_FILTERS.some((f) => f.id === link) ? (link as LinkFilter) : 'todas',
  };
}

/** A consulta da API: só o que a pessoa escolheu. */
export function boardQuery(state: BoardState): string {
  const query = new URLSearchParams();
  if (state.from) query.set('de', state.from);
  if (state.to) query.set('ate', state.to);
  if (state.fundId) query.set('fundo_id', state.fundId);
  if (state.link !== 'todas') query.set('vinculo', state.link);
  return query.toString();
}

/** A mudança na URL da página; o que volta ao padrão sai da consulta. */
export function withBoardState(
  params: URLSearchParams,
  change: Partial<BoardState>
): URLSearchParams {
  const next = new URLSearchParams(params.toString());
  const names: Record<keyof BoardState, string> = {
    from: 'de',
    to: 'ate',
    fundId: 'fundo',
    link: 'vinculo',
  };
  for (const key of Object.keys(change) as (keyof BoardState)[]) {
    const value = change[key] ?? '';
    if (value === '' || value === 'todas') next.delete(names[key]);
    else next.set(names[key], value);
  }
  return next;
}

/** O endereço do livro com o fluxo de lançar boleta aberto: a boleta nasce lá. */
export const POST_BOLETA_HREF = '/operacao/backoffice/lancamentos?lancar=1';
