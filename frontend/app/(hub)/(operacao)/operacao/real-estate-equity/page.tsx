import { Suspense } from 'react';

import { EquityPageFrame } from '@/app/(hub)/(operacao)/_lib/equityPage';
import { EquityDashboard } from '@/modules/investment/real-estate-equity';

/** Operação › Monitoramento › Real Estate Equity: o dashboard do Equity (pacote real-estate-equity). */
export default function Page() {
  return (
    <EquityPageFrame route="/operacao/real-estate-equity" showQuestion={false}>
      <Suspense>
        <EquityDashboard />
      </Suspense>
    </EquityPageFrame>
  );
}
