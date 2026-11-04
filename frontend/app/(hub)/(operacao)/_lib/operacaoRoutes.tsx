import { notFound, redirect } from 'next/navigation';
import type { ReactNode } from 'react';

import { DraftPage } from '@/app/(hub)/_components/DraftPage';
import { EntityPage } from '@/modules/investment/examples';
import { entityHref, findPageByPath, type EntityTypeId } from '@/shared/config/navigation';
import { toSearchParams, parseUrlContext } from '@/shared/lib/urlContext';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function toParams(raw: Record<string, string | string[] | undefined>): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === 'string') params.set(key, value);
  }
  return params;
}

/** A query de contexto (data, visão bitemporal, mesa) que viaja nos links das abas. */
async function contextQuery(searchParams: SearchParams): Promise<string> {
  const context = parseUrlContext(toParams(await searchParams));
  return toSearchParams({ ...context, flow: null }).toString();
}

/** Lista de Operação (Gestoras, Fundos, Ativos…) em rascunho, com o exemplo quando houver. */
export async function renderListPage(
  route: string,
  searchParams: SearchParams,
  example?: (desk: string | null) => ReactNode
) {
  const located = findPageByPath(route);
  if (!located || located.page.route !== route) notFound();
  const raw = await searchParams;
  const { desk } = parseUrlContext(toParams(raw));
  return (
    <DraftPage page={located.page} searchParams={raw}>
      {example ? example(desk) : null}
    </DraftPage>
  );
}

export interface EntityRouteParams {
  id: string;
  aba: string;
  sub?: string[];
  classe?: string;
}

/** Página de entidade: `/operacao/<lista>/:id/:aba[/:subaba]`. */
export async function renderEntityPage(
  entityType: EntityTypeId,
  params: Promise<EntityRouteParams>,
  searchParams: SearchParams
) {
  const { id, aba, sub = [], classe } = await params;
  if (sub.length > 1) notFound();
  return (
    <EntityPage
      entityType={entityType}
      id={entityType === 'classe' && classe ? classe : id}
      tab={aba}
      subTab={sub[0]}
      query={await contextQuery(searchParams)}
    />
  );
}

/** `/operacao/<lista>/:id` sem aba abre a primeira aba do tipo. */
export async function redirectToFirstTab(
  entityType: EntityTypeId,
  params: Promise<{ id: string; classe?: string }>
) {
  const { id, classe } = await params;
  redirect(
    entityType === 'classe'
      ? entityHref({ entityType, id: classe ?? '', parentId: id })
      : entityHref({ entityType, id })
  );
}
