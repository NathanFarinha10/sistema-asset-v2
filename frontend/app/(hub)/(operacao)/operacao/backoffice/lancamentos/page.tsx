import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { LedgerWorkspace, PostBoletaButton } from '@/modules/investment/ledger';
import { canDo } from '@/modules/management/auth';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { LoadingSkeleton } from '@/shared/components/ui/States';
import { findPageByPath } from '@/shared/config/navigation';

const ROUTE = '/operacao/backoffice/lancamentos';

/** Operação › Backoffice › Livro de transações (ADR 0003; pacote livro-e-cota-gerencial). */
export default async function Page() {
  const located = findPageByPath(ROUTE);
  if (!located) notFound();
  const { page } = located;
  const { role } = await getHubContext();
  const permissions = {
    canPost: canDo(role, 'lancar_boleta'),
    canReverse: canDo(role, 'estornar_lancamento'),
    canValue: canDo(role, 'calcular_cota'),
  };
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={page.label}
        question={page.question}
        actions={
          permissions.canPost ? (
            <Suspense fallback={null}>
              <PostBoletaButton />
            </Suspense>
          ) : null
        }
      />
      <Suspense fallback={<LoadingSkeleton variant="table" rows={8} />}>
        <LedgerWorkspace {...permissions} />
      </Suspense>
    </div>
  );
}
