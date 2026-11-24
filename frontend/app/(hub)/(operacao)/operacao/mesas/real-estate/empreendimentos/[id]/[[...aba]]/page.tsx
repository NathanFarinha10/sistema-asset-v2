import { Suspense } from 'react';

import { RealEstateDeskShell } from '@/app/(hub)/(operacao)/_lib/realEstateDesk';
import { EquityProjectPage } from '@/modules/investment/real-estate-equity';

/** Operação › Mesas › Real Estate › Empreendimentos › um empreendimento, com as abas de entidade. */
export default async function Page({
  params,
}: {
  params: Promise<{ id: string; aba?: string[] }>;
}) {
  const { id, aba = [] } = await params;
  return (
    <RealEstateDeskShell active="/operacao/mesas/real-estate/empreendimentos" compact>
      <Suspense>
        <EquityProjectPage id={id} tab={aba[0]} />
      </Suspense>
    </RealEstateDeskShell>
  );
}
