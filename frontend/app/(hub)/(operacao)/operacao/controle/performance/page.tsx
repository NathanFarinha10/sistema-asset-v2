import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { PerformanceWorkspace } from '@/modules/investment/performance';
import { canDo } from '@/modules/management/auth';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { LoadingSkeleton } from '@/shared/components/ui/States';
import { findPageByPath } from '@/shared/config/navigation';
import { parseUrlContext } from '@/shared/lib/urlContext';

const ROUTE = '/operacao/controle/performance';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** Operação › Controle › Performance: quem rendeu quanto contra o benchmark. */
export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const located = findPageByPath(ROUTE);
  if (!located) notFound();
  const { page } = located;
  const { role } = await getHubContext();
  const canEdit = canDo(role, 'editar_cadastro');

  // A data da faixa da seção é o `?data=` da URL: o servidor a lê como a casca a lê.
  const raw = await searchParams;
  const data = typeof raw.data === 'string' ? raw.data : null;
  const { referenceDate } = parseUrlContext({ get: (name) => (name === 'data' ? data : null) });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={page.label} question={page.question} />
      <Suspense fallback={<LoadingSkeleton variant="table" rows={8} />}>
        <PerformanceWorkspace canEdit={canEdit} asOf={referenceDate} />
      </Suspense>
    </div>
  );
}
