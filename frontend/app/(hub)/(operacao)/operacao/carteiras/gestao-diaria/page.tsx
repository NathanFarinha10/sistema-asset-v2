import Link from 'next/link';
import { Suspense } from 'react';

import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { DailyPortfolioWorkspace } from '@/modules/investment/ingestion';
import { canDo } from '@/modules/management/auth';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { LoadingSkeleton } from '@/shared/components/ui/States';

export default async function Page() {
  const { role } = await getHubContext();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Nova Carteira"
        question="Suba o XML, confirme a data lida e publique a carteira da classe."
        actions={
          <Link
            className="text-body-md text-primary underline-offset-2 hover:underline"
            href="/operacao/backoffice/ingestao"
          >
            Histórico de arquivos
          </Link>
        }
      />
      <Suspense fallback={<LoadingSkeleton variant="table" rows={5} />}>
        <DailyPortfolioWorkspace
          canUpload={canDo(role, 'enviar_arquivo')}
          canReview={canDo(role, 'reconciliar')}
        />
      </Suspense>
    </div>
  );
}
