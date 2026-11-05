import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { canDo } from '@/modules/management/auth';
import { NewUnitButton, OrgWorkspace } from '@/modules/management/people-org';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { LoadingSkeleton } from '@/shared/components/ui/States';
import { findPageByPath } from '@/shared/config/navigation';

const ROUTE = '/gestao/organizacao';

/** Gestão › Organização: o organograma do grupo, as mesas e os cargos (ADR 0012). */
export default async function Page() {
  const located = findPageByPath(ROUTE);
  if (!located) notFound();
  const { page } = located;
  const { role } = await getHubContext();
  const canEdit = canDo(role, 'editar_organizacao');
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={page.label}
        question={page.question}
        actions={
          canEdit ? (
            <Suspense fallback={null}>
              <NewUnitButton />
            </Suspense>
          ) : null
        }
      />
      <Suspense fallback={<LoadingSkeleton variant="page" rows={6} />}>
        <OrgWorkspace canEdit={canEdit} />
      </Suspense>
    </div>
  );
}
