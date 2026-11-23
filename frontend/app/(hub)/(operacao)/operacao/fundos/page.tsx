import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { FundList } from '@/modules/investment/funds';
import { ContextDateControl } from '@/shared/components/ui/ContextDateControl';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { LoadingSkeleton } from '@/shared/components/ui/States';
import { findPageByPath } from '@/shared/config/navigation';

const ROUTE = '/operacao/fundos';

/** Operação › Fundos: como está cada fundo no dia. */
export default function Page() {
  const located = findPageByPath(ROUTE);
  if (!located) notFound();
  const { page } = located;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={page.label}
        actions={
          <Suspense>
            <ContextDateControl />
          </Suspense>
        }
      />
      <Suspense fallback={<LoadingSkeleton variant="table" rows={8} />}>
        <FundList />
      </Suspense>
    </div>
  );
}
