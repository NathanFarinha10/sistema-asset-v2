import { Suspense } from 'react';

import { EquityPageFrame } from '@/app/(hub)/(operacao)/_lib/equityPage';
import { EquityOrganogram } from '@/modules/investment/real-estate-equity';

/** Operação › Monitoramento › Real Estate Equity › Organograma: a cadeia de participação, desenhada do Cadastro. */
export default function Page() {
  return (
    <EquityPageFrame route="/operacao/real-estate-equity/organograma" showQuestion={false}>
      <Suspense>
        <EquityOrganogram />
      </Suspense>
    </EquityPageFrame>
  );
}
