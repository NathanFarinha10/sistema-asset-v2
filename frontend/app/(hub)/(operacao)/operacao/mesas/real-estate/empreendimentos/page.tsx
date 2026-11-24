import { Suspense } from 'react';

import { RealEstateDeskShell } from '@/app/(hub)/(operacao)/_lib/realEstateDesk';
import { EquityProjects } from '@/modules/investment/real-estate-equity';

/** Operação › Mesas › Real Estate › Empreendimentos: um empreendimento por linha. */
export default function Page() {
  return (
    <RealEstateDeskShell active="/operacao/mesas/real-estate/empreendimentos">
      <Suspense>
        <EquityProjects />
      </Suspense>
    </RealEstateDeskShell>
  );
}
