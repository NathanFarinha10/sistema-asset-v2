import { z } from 'zod';

import { FLOWS } from '@/shared/config/navigation';

/**
 * O contexto de tela viaja na URL (ADR 0009): copiar o link reproduz o que a pessoa via.
 * - `?data=` data de referência; ausente = hoje.
 * - `?conhecido=` visão bitemporal "como sabíamos em"; ausente = como sabemos hoje.
 * - `?mesa=` mesa escolhida; ausente = todas as mesas.
 * - `?fluxo=` fluxo guiado aberto no painel lateral.
 */
export interface UrlContext {
  referenceDate: string | null;
  knownAt: string | null;
  desk: string | null;
  flow: string | null;
}

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
// As mesas são dado (ADR 0012): `?mesa=` é o slug de uma mesa cadastrada. Aqui só se confere a
// forma; a casca descarta a mesa que não existe quando a lista chega.
const deskSlug = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .max(60);
const flowIds = new Set(FLOWS.map((flow) => flow.id));

type ParamSource = Pick<URLSearchParams, 'get'>;

/** Lê o contexto da URL. Valor inválido é ignorado, nunca vira erro na tela. */
export function parseUrlContext(params: ParamSource): UrlContext {
  const date = isoDate.safeParse(params.get('data'));
  const known = isoDate.safeParse(params.get('conhecido'));
  const desk = deskSlug.safeParse(params.get('mesa'));
  const flow = params.get('fluxo');
  return {
    referenceDate: date.success ? date.data : null,
    knownAt: known.success ? known.data : null,
    desk: desk.success ? desk.data : null,
    flow: flow && flowIds.has(flow) ? flow : null,
  };
}

const PARAM_NAMES: Record<keyof UrlContext, string> = {
  referenceDate: 'data',
  knownAt: 'conhecido',
  desk: 'mesa',
  flow: 'fluxo',
};

/** Escreve o contexto na query, omitindo o que está no padrão. */
export function toSearchParams(context: Partial<UrlContext>): URLSearchParams {
  const params = new URLSearchParams();
  for (const key of Object.keys(PARAM_NAMES) as (keyof UrlContext)[]) {
    const value = context[key];
    if (value) params.set(PARAM_NAMES[key], value);
  }
  return params;
}

/**
 * Leva a data, a visão bitemporal e a mesa para outro endereço. O fluxo não viaja: ele
 * pertence à página em que foi aberto.
 */
export function withContext(href: string, context: UrlContext): string {
  const query = toSearchParams({ ...context, flow: null }).toString();
  return query ? `${href}?${query}` : href;
}

/** Hoje, no fuso de São Paulo, em AAAA-MM-DD. */
export function todayIso(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}
