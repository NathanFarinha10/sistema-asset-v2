import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { isManagerKey, isManagerTab, ManagerPage } from '@/modules/investment/funds';
import { LoadingSkeleton } from '@/shared/components/ui/States';

/**
 * A página da gestora: `/operacao/gestoras/:id/:aba`, com o CNPJ (14 dígitos) ou `nao_informada`
 * no lugar do id. Aba sem conteúdo ainda não existe.
 */
export default async function Page({
  params,
}: {
  params: Promise<{ id: string; aba: string; sub?: string[] }>;
}) {
  const { id, aba, sub = [] } = await params;
  if (!isManagerKey(id) || !isManagerTab(aba) || sub.length > 0) notFound();
  return (
    <Suspense fallback={<LoadingSkeleton variant="page" rows={6} />}>
      <ManagerPage id={id} tab={aba} />
    </Suspense>
  );
}
