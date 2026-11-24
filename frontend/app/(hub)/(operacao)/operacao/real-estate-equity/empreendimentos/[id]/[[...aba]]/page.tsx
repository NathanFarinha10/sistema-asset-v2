import { Suspense } from 'react';

import { EquityPageFrame } from '@/app/(hub)/(operacao)/_lib/equityPage';
import { EquityProjectPage } from '@/modules/investment/real-estate-equity';

/** Operação › Monitoramento › Real Estate Equity › Empreendimentos › um empreendimento, com as abas de entidade. */
export default async function Page({
  params,
}: {
  params: Promise<{ id: string; aba?: string[] }>;
}) {
  const { id, aba = [] } = await params;
  return (
    <EquityPageFrame route="/operacao/real-estate-equity/empreendimentos" compact>
      <Suspense>
        <EquityProjectPage id={id} tab={aba[0]} />
      </Suspense>
    </EquityPageFrame>
  );
}
