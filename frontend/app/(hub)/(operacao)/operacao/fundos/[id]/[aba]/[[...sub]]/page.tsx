import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { z } from 'zod';

import { FundPage, isFundTab } from '@/modules/investment/funds';
import { LoadingSkeleton } from '@/shared/components/ui/States';

const uuid = z.uuid();

/** A página do fundo: `/operacao/fundos/:id/:aba`. Aba sem conteúdo ainda não existe. */
export default async function Page({
  params,
}: {
  params: Promise<{ id: string; aba: string; sub?: string[] }>;
}) {
  const { id, aba, sub = [] } = await params;
  if (!uuid.safeParse(id).success || !isFundTab(aba) || sub.length > 0) notFound();
  return (
    <Suspense fallback={<LoadingSkeleton variant="page" rows={6} />}>
      <FundPage id={id} tab={aba} />
    </Suspense>
  );
}
