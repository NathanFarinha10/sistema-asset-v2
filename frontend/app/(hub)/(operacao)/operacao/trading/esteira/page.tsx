import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import {
  NewOperationButton,
  PipelineBoard,
  ProspectOperationLauncher,
} from '@/modules/investment/trading';
import { canDo } from '@/modules/management/auth';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { LoadingSkeleton } from '@/shared/components/ui/States';
import { findPageByPath } from '@/shared/config/navigation';

const ROUTE = '/operacao/trading/esteira';

/** Operação › Trading › Esteira (pacote esteira-e-comite; ADR 0012, fase 3). */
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
        actions={canDo(role, 'esteira_solicitar') ? <NewOperationButton /> : null}
      />
      <Suspense fallback={<LoadingSkeleton variant="table" rows={6} />}>
        <ProspectOperationLauncher canRequest={canDo(role, 'esteira_solicitar')} />
        <PipelineBoard />
      </Suspense>
    </div>
  );
}
