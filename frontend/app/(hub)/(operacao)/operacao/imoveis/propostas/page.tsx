import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { RealEstateProposals } from '@/modules/investment/real-estate';
import { canDo } from '@/modules/management/auth';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { findPageByPath } from '@/shared/config/navigation';

const ROUTE = '/operacao/imoveis/propostas';

/** Operação › Monitoramento › Imóveis › Propostas: o funil de todos os imóveis. */
export default async function Page() {
  const located = findPageByPath(ROUTE);
  if (!located) notFound();
  const { page } = located;
  const { role } = await getHubContext();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={page.label} />
      <Suspense>
        <RealEstateProposals
          canManage={canDo(role, 'gerir_imoveis')}
          canEditRegistry={canDo(role, 'editar_cadastro')}
        />
      </Suspense>
    </div>
  );
}
