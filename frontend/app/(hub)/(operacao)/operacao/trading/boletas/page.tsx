import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { RegisterBoletaButton } from '@/modules/investment/movements';
import { BoletaBoard } from '@/modules/investment/trading';
import { canDo } from '@/modules/management/auth';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { LoadingSkeleton } from '@/shared/components/ui/States';
import { findPageByPath } from '@/shared/config/navigation';

const ROUTE = '/operacao/trading/boletas';

/** Operação › Trading › Boletas: as boletas registradas de todos os fundos, lidas com a esteira. */
export default async function Page() {
  const located = findPageByPath(ROUTE);
  if (!located) notFound();
  const { page } = located;
  const { role } = await getHubContext();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={page.label}
        question={page.question}
        actions={canDo(role, 'lancar_boleta') ? <RegisterBoletaButton /> : null}
      />
      <Suspense fallback={<LoadingSkeleton variant="table" rows={6} />}>
        <BoletaBoard canCancel={canDo(role, 'lancar_boleta')} />
      </Suspense>
    </div>
  );
}
