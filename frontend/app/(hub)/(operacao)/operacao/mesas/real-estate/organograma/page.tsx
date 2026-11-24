import { Suspense } from 'react';

import { RealEstateDeskShell } from '@/app/(hub)/(operacao)/_lib/realEstateDesk';
import { EquityOrganogram } from '@/modules/investment/real-estate-equity';

/** Operação › Mesas › Real Estate › Organograma: a cadeia de participação, desenhada do Cadastro. */
export default function Page() {
  return (
    <RealEstateDeskShell active="/operacao/mesas/real-estate/organograma">
      <Suspense>
        <EquityOrganogram />
      </Suspense>
    </RealEstateDeskShell>
  );
}
