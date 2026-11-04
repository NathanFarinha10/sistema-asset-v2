import { notFound, redirect } from 'next/navigation';

import { findSectionByPath, resolveRoute } from '@/shared/config/navigation';

import { DraftPage } from './DraftPage';

export interface CatchAllProps {
  params: Promise<{ slug?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/**
 * Casca das rotas catch-all de cada seção: acha a página no mapa e desenha o rascunho.
 * Endereço que não está no mapa é 404 — página nova entra primeiro no JSON.
 */
export async function renderDraftRoute(prefix: string, { params, searchParams }: CatchAllProps) {
  const { slug = [] } = await params;
  const pathname = [prefix, ...slug].join('/');
  const resolved = resolveRoute(pathname);
  if (!resolved) {
    // A raiz da seção (`/cadastro`) leva à página de entrada dela.
    const section = findSectionByPath(pathname);
    if (section && pathname === prefix) redirect(section.entryRoute);
    notFound();
  }

  return (
    <DraftPage
      page={resolved.page}
      searchParams={await searchParams}
      detailId={resolved.kind === 'detail' ? resolved.detailId : undefined}
    />
  );
}
