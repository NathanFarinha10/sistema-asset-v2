import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { DayOverview } from '@/modules/investment/closing';
import { OpenOperationsCard } from '@/modules/investment/trading';
import { QueueCounters } from '@/modules/task/queues';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { LoadingSkeleton } from '@/shared/components/ui/States';
import { findPageByPath } from '@/shared/config/navigation';

const ROUTE = '/inicio/dia';

/** Dashboard Geral › Dia da operação: o dia fechou? (pacote dashboard-geral) */
export default function Page() {
  const located = findPageByPath(ROUTE);
  if (!located) notFound();
  const { page } = located;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={page.label} question={page.question} />
      <Suspense fallback={<LoadingSkeleton variant="figures" />}>
        <DayOverview />
      </Suspense>
      <div className="grid gap-6 lg:grid-cols-2">
        <QueueCounters />
        <OpenOperationsCard />
      </div>
    </div>
  );
}
