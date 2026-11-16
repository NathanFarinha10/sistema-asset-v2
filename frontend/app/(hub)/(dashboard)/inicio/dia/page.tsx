import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { DayOverview, UpcomingEvents } from '@/modules/investment/closing';
import { PipelineSnapshot } from '@/modules/investment/trading';
import { TeamBoard } from '@/modules/task/queues';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { LoadingSkeleton } from '@/shared/components/ui/States';
import { findPageByPath } from '@/shared/config/navigation';

const ROUTE = '/inicio/dia';

/** Dashboard Geral › Operações: o dia fechou, o que vem aí e como está o trabalho da equipe. */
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
      <Suspense fallback={<LoadingSkeleton variant="table" rows={4} />}>
        <UpcomingEvents />
      </Suspense>
      <TeamBoard />
      <PipelineSnapshot />
    </div>
  );
}
