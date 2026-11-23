import { Suspense } from 'react';

import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { ReconciliationWorkspace } from '@/modules/investment/reconciliation';
import { canDo } from '@/modules/management/auth';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { LoadingSkeleton } from '@/shared/components/ui/States';

/** Operação › Backoffice › Reconciliação (ADR 0003; pacote reconciliacao). */
export default async function Page() {
  const { role } = await getHubContext();
  const canWrite = canDo(role, 'reconciliar');
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Reconciliação" question="Consulte e trate quebras já registradas." />
      <Suspense fallback={<LoadingSkeleton variant="table" rows={8} />}>
        <ReconciliationWorkspace canWrite={canWrite} />
      </Suspense>
    </div>
  );
}
