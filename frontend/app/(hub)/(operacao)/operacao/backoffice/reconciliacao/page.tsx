import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { ReconciliationWorkspace } from '@/modules/investment/reconciliation';
import { canDo } from '@/modules/management/auth';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { LoadingSkeleton } from '@/shared/components/ui/States';
import { findPageByPath } from '@/shared/config/navigation';

const ROUTE = '/operacao/backoffice/reconciliacao';

/** Operação › Backoffice › Reconciliação (ADR 0003; pacote reconciliacao). */
export default async function Page() {
  const located = findPageByPath(ROUTE);
  if (!located) notFound();
  const { page } = located;
  const { role } = await getHubContext();
  const canWrite = canDo(role, 'reconciliar');
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={page.label} question={page.question} />
      <Suspense fallback={<LoadingSkeleton variant="table" rows={8} />}>
        <ReconciliationWorkspace canWrite={canWrite} />
      </Suspense>
    </div>
  );
}
