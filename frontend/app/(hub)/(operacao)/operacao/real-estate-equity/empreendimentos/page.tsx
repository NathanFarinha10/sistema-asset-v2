import { Suspense } from 'react';

import { EquityPageFrame } from '@/app/(hub)/(operacao)/_lib/equityPage';
import { EquityProjects } from '@/modules/investment/real-estate-equity';

/** Operação › Monitoramento › Real Estate Equity › Empreendimentos: um empreendimento por linha. */
export default function Page() {
  return (
    <EquityPageFrame route="/operacao/real-estate-equity/empreendimentos" showQuestion={false}>
      <Suspense>
        <EquityProjects />
      </Suspense>
    </EquityPageFrame>
  );
}
