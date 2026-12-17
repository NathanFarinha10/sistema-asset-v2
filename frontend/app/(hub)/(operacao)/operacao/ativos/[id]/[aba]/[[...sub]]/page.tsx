import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { z } from 'zod';

import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { AssetPage, isAssetSubTab, isAssetTab } from '@/modules/investment/assets';
import { canDo } from '@/modules/management/auth';
import { LoadingSkeleton } from '@/shared/components/ui/States';

const uuid = z.uuid();

/**
 * A página do ativo: `/operacao/ativos/:id/:aba`; a Governança tem as sub-abas Agenda e
 * Histórico. Aba sem conteúdo ainda não existe.
 */
export default async function Page({
  params,
}: {
  params: Promise<{ id: string; aba: string; sub?: string[] }>;
}) {
  const { id, aba, sub = [] } = await params;
  // A sub-aba "Detido por" é a própria Carteira, até Lastros e Negociações existirem.
  const subOk =
    sub.length === 0 ||
    (aba === 'carteira' && sub.length === 1 && sub[0] === 'detido-por') ||
    (sub.length === 1 && isAssetSubTab(aba, sub[0]));
  if (!uuid.safeParse(id).success || !isAssetTab(aba) || !subOk) notFound();
  const { role } = await getHubContext();
  return (
    <Suspense fallback={<LoadingSkeleton variant="page" rows={6} />}>
      <AssetPage id={id} tab={aba} subTab={sub[0]} canManageAgenda={canDo(role, 'gerir_agenda')} />
    </Suspense>
  );
}
