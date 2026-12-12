import { Suspense } from 'react';

import { EquityPageFrame } from '@/app/(hub)/(operacao)/_lib/equityPage';
import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { EquityBookPage } from '@/modules/investment/real-estate-equity';
import { canDo } from '@/modules/management/auth';

/** Operação › Monitoramento › Real Estate Equity › Books › um book, com os gráficos na largura toda. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { role } = await getHubContext();
  return (
    <EquityPageFrame route="/operacao/real-estate-equity/books" compact showQuestion={false}>
      <Suspense>
        <EquityBookPage id={id} canManage={canDo(role, 'gerir_books_equity')} />
      </Suspense>
    </EquityPageFrame>
  );
}
