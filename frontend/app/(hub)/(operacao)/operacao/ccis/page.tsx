import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { CreditList } from '@/modules/investment/underlyings';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { LoadingSkeleton } from '@/shared/components/ui/States';
import { findPageByPath } from '@/shared/config/navigation';

const ROUTE = '/operacao/ccis';

/** Operação › Monitoramento › CCIs: as CCIs que os fundos carregam, com rating e provisão do motor. */
export default function Page() {
  const located = findPageByPath(ROUTE);
  if (!located) notFound();
  const { page } = located;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={page.label} question={page.question} />
      <Suspense fallback={<LoadingSkeleton variant="figures" rows={2} />}>
        <CreditList />
      </Suspense>
    </div>
  );
}
