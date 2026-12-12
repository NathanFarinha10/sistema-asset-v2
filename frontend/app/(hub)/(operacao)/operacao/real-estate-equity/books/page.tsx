import { Suspense } from 'react';

import { EquityPageFrame } from '@/app/(hub)/(operacao)/_lib/equityPage';
import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { EquityBooks } from '@/modules/investment/real-estate-equity';
import { canDo } from '@/modules/management/auth';

/** Operação › Monitoramento › Real Estate Equity › Books: os cenários de alocação sobre fluxos. */
export default async function Page() {
  const { role } = await getHubContext();
  return (
    <EquityPageFrame route="/operacao/real-estate-equity/books" showQuestion={false}>
      <Suspense>
        <EquityBooks canManage={canDo(role, 'gerir_books_equity')} />
      </Suspense>
    </EquityPageFrame>
  );
}
