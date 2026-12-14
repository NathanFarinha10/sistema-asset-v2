import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { BoletaBoard, PostBoletaLink } from '@/modules/investment/trading';
import { canDo } from '@/modules/management/auth';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { LoadingSkeleton } from '@/shared/components/ui/States';
import { findPageByPath } from '@/shared/config/navigation';

const ROUTE = '/operacao/trading/boletas';

/** Operação › Trading › Boletas: as boletas do livro de todos os fundos, lidas com a esteira. */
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
        actions={canDo(role, 'lancar_boleta') ? <PostBoletaLink /> : null}
      />
      <Suspense fallback={<LoadingSkeleton variant="table" rows={6} />}>
        <BoletaBoard />
      </Suspense>
    </div>
  );
}
