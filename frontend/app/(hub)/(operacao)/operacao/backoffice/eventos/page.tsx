import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { EventsWorkspace } from '@/modules/investment/events';
import { canDo } from '@/modules/management/auth';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { LoadingSkeleton } from '@/shared/components/ui/States';
import { findPageByPath } from '@/shared/config/navigation';

const ROUTE = '/operacao/backoffice/eventos';

/**
 * Operação › Backoffice › Eventos. Fase A: eventos de cota por classe. Fase B (`?aba=ativos`):
 * eventos de ativos (rendimento, juros, amortização e vencimento).
 */
export default async function Page() {
  const located = findPageByPath(ROUTE);
  if (!located) notFound();
  const { page } = located;
  const { role } = await getHubContext();
  const canWrite = canDo(role, 'lancar_evento');
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={page.label} question={page.question} />
      <Suspense fallback={<LoadingSkeleton variant="table" rows={8} />}>
        <EventsWorkspace canWrite={canWrite} />
      </Suspense>
    </div>
  );
}
