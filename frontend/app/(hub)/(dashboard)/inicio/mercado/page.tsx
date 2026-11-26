import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { canDo } from '@/modules/management/auth';
import { MarketOverview } from '@/modules/registration/market-references';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { LoadingSkeleton } from '@/shared/components/ui/States';
import { findPageByPath } from '@/shared/config/navigation';

const ROUTE = '/inicio/mercado';

/** Dashboard Geral › Mercado (pacote dashboard-geral, fase B). */
export default async function Page() {
  const located = findPageByPath(ROUTE);
  if (!located) notFound();
  const { page } = located;
  const { role } = await getHubContext();
  return (
    // Sem a pergunta da página (pedido de 16/11/2026). O título e o botão "Coletar agora" ficam
    // na mesma linha, dentro do MarketOverview; enquanto ele carrega, o título já aparece.
    <Suspense
      fallback={
        <div className="flex flex-col gap-6">
          <PageHeader title={page.label} />
          <LoadingSkeleton variant="figures" />
        </div>
      }
    >
      <MarketOverview title={page.label} canCollect={canDo(role, 'coletar_mercado')} />
    </Suspense>
  );
}
