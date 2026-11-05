import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { z } from 'zod';

import { AssetPage, isAssetTab } from '@/modules/investment/assets';
import { LoadingSkeleton } from '@/shared/components/ui/States';

const uuid = z.uuid();

/** A página do ativo: `/operacao/ativos/:id/:aba`. Aba sem conteúdo ainda não existe. */
export default async function Page({
  params,
}: {
  params: Promise<{ id: string; aba: string; sub?: string[] }>;
}) {
  const { id, aba, sub = [] } = await params;
  // A sub-aba "Detido por" é a própria Carteira, até Lastros e Negociações existirem.
  const subOk =
    sub.length === 0 || (aba === 'carteira' && sub.length === 1 && sub[0] === 'detido-por');
  if (!uuid.safeParse(id).success || !isAssetTab(aba) || !subOk) notFound();
  return (
    <Suspense fallback={<LoadingSkeleton variant="page" rows={6} />}>
      <AssetPage id={id} tab={aba} />
    </Suspense>
  );
}
