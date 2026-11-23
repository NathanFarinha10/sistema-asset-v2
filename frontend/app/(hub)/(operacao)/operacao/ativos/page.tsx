import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { AssetList } from '@/modules/investment/assets';
import { ContextDateControl } from '@/shared/components/ui/ContextDateControl';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { LoadingSkeleton } from '@/shared/components/ui/States';
import { findPageByPath } from '@/shared/config/navigation';

const ROUTE = '/operacao/ativos';

/** Operação › Ativos: o que os fundos têm, por ativo. */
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
      <Suspense fallback={<LoadingSkeleton variant="table" rows={8} />}>
        <AssetList />
      </Suspense>
    </div>
  );
}
