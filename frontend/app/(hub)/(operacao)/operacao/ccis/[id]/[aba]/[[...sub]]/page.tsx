import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { z } from 'zod';

import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { CreditPage, isCreditSubTab, isCreditTab } from '@/modules/investment/underlyings';
import { canDo } from '@/modules/management/auth';
import { LoadingSkeleton } from '@/shared/components/ui/States';

const uuid = z.uuid();

/** A página de uma CCI: `/operacao/ccis/:id/:aba[/:subaba]`. Aba sem conteúdo não existe. */
export default async function Page({
  params,
}: {
  params: Promise<{ id: string; aba: string; sub?: string[] }>;
}) {
  const { id, aba, sub = [] } = await params;
  const subOk = sub.length === 0 || (sub.length === 1 && isCreditSubTab(aba, sub[0]));
  if (!uuid.safeParse(id).success || !isCreditTab(aba) || !subOk) notFound();
  const { role } = await getHubContext();
  return (
    <Suspense fallback={<LoadingSkeleton variant="page" rows={6} />}>
      <CreditPage id={id} tab={aba} subTab={sub[0]} canManage={canDo(role, 'gerir_credito')} />
    </Suspense>
  );
}
