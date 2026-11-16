import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { SimulatorWorkspace } from '@/modules/investment/trading';
import { canDo } from '@/modules/management/auth';
import { LoadingSkeleton } from '@/shared/components/ui/States';
import { findPageByPath } from '@/shared/config/navigation';
import { parseUrlContext } from '@/shared/lib/urlContext';

const ROUTE = '/operacao/trading/simulador';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** Operação › Trading › Simulador: se eu fizer isto, o fundo continua dentro das regras? */
export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const located = findPageByPath(ROUTE);
  if (!located) notFound();
  const { page } = located;
  const { role } = await getHubContext();

  // A data-base da faixa da seção é o `?data=` da URL: o servidor a lê como a casca a lê.
  const raw = await searchParams;
  const data = typeof raw.data === 'string' ? raw.data : null;
  const { referenceDate } = parseUrlContext({ get: (name) => (name === 'data' ? data : null) });

  return (
    <Suspense fallback={<LoadingSkeleton variant="page" />}>
      <SimulatorWorkspace
        title={page.label}
        question={page.question}
        canSave={canDo(role, 'simular_operacao')}
        asOf={referenceDate}
      />
    </Suspense>
  );
}
