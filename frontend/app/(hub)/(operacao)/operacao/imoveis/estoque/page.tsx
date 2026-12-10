import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { RealEstateStock } from '@/modules/investment/real-estate';
import { canDo } from '@/modules/management/auth';
import { ContextDateControl } from '@/shared/components/ui/ContextDateControl';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { findPageByPath } from '@/shared/config/navigation';

const ROUTE = '/operacao/imoveis/estoque';

/** Operação › Monitoramento › Imóveis › Estoque: os imóveis e o que se edita neles. */
export default async function Page() {
  const located = findPageByPath(ROUTE);
  if (!located) notFound();
  const { page } = located;
  const { role } = await getHubContext();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={page.label}
        actions={
          <Suspense>
            <ContextDateControl />
          </Suspense>
        }
      />
      <Suspense>
        <RealEstateStock
          canManage={canDo(role, 'gerir_imoveis')}
          canEditRegistry={canDo(role, 'editar_cadastro')}
        />
      </Suspense>
    </div>
  );
}
