import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { canDo } from '@/modules/management/auth';
import { RelationsWorkspace } from '@/modules/opportunity/investor-relations';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { LoadingSkeleton } from '@/shared/components/ui/States';
import { findPageByPath } from '@/shared/config/navigation';

const ROUTE = '/oportunidades/investidores';

/**
 * Oportunidades › Relações com Investidores: o painel da prospecção, o fluxo de prospecção, o
 * cadastro de investidores e parceiros, as tarefas de captação e o funil de negócios.
 */
export default async function Page() {
  const located = findPageByPath(ROUTE);
  if (!located) notFound();
  const { role } = await getHubContext();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={located.page.label} question={located.page.question} />
      <Suspense fallback={<LoadingSkeleton variant="page" rows={6} />}>
        <RelationsWorkspace canEdit={canDo(role, 'gerir_oportunidades')} />
      </Suspense>
    </div>
  );
}
