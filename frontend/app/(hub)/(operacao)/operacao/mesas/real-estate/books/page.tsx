import { Suspense } from 'react';

import { RealEstateDeskShell } from '@/app/(hub)/(operacao)/_lib/realEstateDesk';
import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { EquityBooks } from '@/modules/investment/real-estate-equity';
import { canDo } from '@/modules/management/auth';

/** Operação › Mesas › Real Estate › Books: os cenários de alocação sobre fluxos. */
export default async function Page() {
  const { role } = await getHubContext();
  return (
    <RealEstateDeskShell active="/operacao/mesas/real-estate/books">
      <Suspense>
        <EquityBooks canManage={canDo(role, 'gerir_books_equity')} />
      </Suspense>
    </RealEstateDeskShell>
  );
}
