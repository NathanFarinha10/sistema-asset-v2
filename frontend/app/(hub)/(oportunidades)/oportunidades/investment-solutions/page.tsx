import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { canDo } from '@/modules/management/auth';
import { PipelineWorkspace } from '@/modules/opportunity/pipelines';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { LoadingSkeleton } from '@/shared/components/ui/States';
import { findPageByPath } from '@/shared/config/navigation';

const ROUTE = '/oportunidades/investment-solutions';

/** Oportunidades › Investment Solutions: em que etapa está cada cliente e cada mandato? (pacote oportunidades). */
export default async function Page() {
  const located = findPageByPath(ROUTE);
  if (!located) notFound();
  const { role } = await getHubContext();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={located.page.label} />
      <Suspense fallback={<LoadingSkeleton variant="page" rows={6} />}>
        <PipelineWorkspace
          area="investment_solutions"
          canEdit={canDo(role, 'gerir_oportunidades')}
        />
      </Suspense>
    </div>
  );
}
