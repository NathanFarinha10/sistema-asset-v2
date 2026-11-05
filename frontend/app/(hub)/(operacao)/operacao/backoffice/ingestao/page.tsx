import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { IngestionCatalog, SendFileButton } from '@/modules/investment/ingestion';
import { canDo } from '@/modules/management/auth';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { LoadingSkeleton } from '@/shared/components/ui/States';
import { findPageByPath } from '@/shared/config/navigation';

const ROUTE = '/operacao/backoffice/ingestao';

/** Operação › Backoffice › Ingestão (ADR 0007; pacote ingestao-xml-anbima). */
export default async function Page() {
  const located = findPageByPath(ROUTE);
  if (!located) notFound();
  const { page } = located;
  const { role } = await getHubContext();
  const canSend = canDo(role, 'enviar_arquivo');
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={page.label}
        question={page.question}
        actions={
          canSend ? (
            <Suspense fallback={null}>
              <SendFileButton />
            </Suspense>
          ) : null
        }
      />
      <Suspense fallback={<LoadingSkeleton variant="table" rows={8} />}>
        <IngestionCatalog canSend={canSend} />
      </Suspense>
    </div>
  );
}
