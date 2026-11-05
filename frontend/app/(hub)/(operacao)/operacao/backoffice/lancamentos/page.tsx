import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { LedgerWorkspace, PostBoletaButton } from '@/modules/investment/ledger';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { LoadingSkeleton } from '@/shared/components/ui/States';
import { findPageByPath } from '@/shared/config/navigation';

const ROUTE = '/operacao/backoffice/lancamentos';

/** Operação › Backoffice › Livro de transações (ADR 0003; pacote livro-e-cota-gerencial). */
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
          <Suspense fallback={null}>
            <PostBoletaButton />
          </Suspense>
        }
      />
      <Suspense fallback={<LoadingSkeleton variant="table" rows={8} />}>
        <LedgerWorkspace />
      </Suspense>
    </div>
  );
}
