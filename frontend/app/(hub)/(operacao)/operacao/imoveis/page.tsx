import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { RealEstateDashboard } from '@/modules/investment/real-estate';
import { ContextDateControl } from '@/shared/components/ui/ContextDateControl';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { findPageByPath } from '@/shared/config/navigation';

const ROUTE = '/operacao/imoveis';

/** Operação › Monitoramento › Imóveis: a visão geral dos imóveis pela carteira. */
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
      <Suspense>
        <RealEstateDashboard />
      </Suspense>
    </div>
  );
}
