import { Suspense } from 'react';

import { EquityPageFrame } from '@/app/(hub)/(operacao)/_lib/equityPage';
import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { EquityProjectPage } from '@/modules/investment/real-estate-equity';
import { canDo } from '@/modules/management/auth';

/** Operação › Monitoramento › Real Estate Equity › Empreendimentos › um empreendimento, com as abas de entidade. */
export default async function Page({
  params,
}: {
  params: Promise<{ id: string; aba?: string[] }>;
}) {
  const { id, aba = [] } = await params;
  const { role } = await getHubContext();
  return (
    <EquityPageFrame route="/operacao/real-estate-equity/empreendimentos" compact inlineDate>
      <Suspense>
        <EquityProjectPage id={id} tab={aba[0]} canAdjust={canDo(role, 'ajustar_fluxos_equity')} />
      </Suspense>
    </EquityPageFrame>
  );
}
