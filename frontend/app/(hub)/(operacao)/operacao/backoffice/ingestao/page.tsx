import Link from 'next/link';
import { Suspense } from 'react';

import { IngestionCatalog } from '@/modules/investment/ingestion';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { LoadingSkeleton } from '@/shared/components/ui/States';

/** Operação › Backoffice › Arquivos de Carteira (ADR 0007). */
export default function Page() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Arquivos de Carteira"
        question="Consulte os arquivos recebidos e as versões anteriores."
        actions={
          <Link
            className="text-body-md text-primary underline-offset-2 hover:underline"
            href="/operacao/carteiras/gestao-diaria"
          >
            Abrir Gestão Diária
          </Link>
        }
      />
      <Suspense fallback={<LoadingSkeleton variant="table" rows={8} />}>
        <IngestionCatalog canSend={false} />
      </Suspense>
    </div>
  );
}
