import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { IngestionCatalog, SendFileButton } from '@/modules/investment/ingestion';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { LoadingSkeleton } from '@/shared/components/ui/States';
import { findPageByPath } from '@/shared/config/navigation';

const ROUTE = '/operacao/backoffice/ingestao';

/** Operação › Backoffice › Ingestão (ADR 0007; pacote ingestao-xml-anbima). */
export default function Page() {
  const located = findPageByPath(ROUTE);
  if (!located) notFound();
  const { page } = located;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={page.label}
        question={page.question}
        actions={
          <Suspense fallback={null}>
            <SendFileButton />
          </Suspense>
        }
      />
      <Suspense fallback={<LoadingSkeleton variant="table" rows={8} />}>
        <IngestionCatalog />
      </Suspense>
    </div>
  );
}
