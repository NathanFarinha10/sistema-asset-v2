import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { AssetClassEvolutionCard, AssetClassExposureCard } from '@/modules/investment/assets';
import { ManagerList } from '@/modules/investment/funds';
import { ContextDateControl } from '@/shared/components/ui/ContextDateControl';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { LoadingSkeleton } from '@/shared/components/ui/States';
import { findPageByPath } from '@/shared/config/navigation';

const ROUTE = '/operacao/gestoras';

/** Operação › Gestão de Fundos › Gestoras: quanto cada gestora da casa administra. */
export default function Page() {
  const located = findPageByPath(ROUTE);
  if (!located) notFound();
  const { page } = located;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={page.label}
        question={page.question}
        actions={
          <Suspense>
            <ContextDateControl />
          </Suspense>
        }
      />
      <Suspense fallback={<LoadingSkeleton variant="table" rows={4} />}>
        <ManagerList
          evolution={
            <Suspense fallback={<LoadingSkeleton variant="table" rows={4} />}>
              <AssetClassEvolutionCard />
            </Suspense>
          }
          composition={
            <Suspense fallback={<LoadingSkeleton variant="table" rows={4} />}>
              <AssetClassExposureCard />
            </Suspense>
          }
        />
      </Suspense>
    </div>
  );
}
