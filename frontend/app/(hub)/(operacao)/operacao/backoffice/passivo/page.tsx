import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { LiabilitiesWorkspace } from '@/modules/investment/liabilities';
import { canDo } from '@/modules/management/auth';
import { LoadingSkeleton } from '@/shared/components/ui/States';
import { findPageByPath } from '@/shared/config/navigation';
import { parseUrlContext } from '@/shared/lib/urlContext';

const ROUTE = '/operacao/backoffice/passivo';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** Operação › Backoffice › Passivo: quem aplicou e resgatou, e o que está para sair? */
export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const located = findPageByPath(ROUTE);
  if (!located) notFound();
  const { page } = located;
  const { role } = await getHubContext();
  const canWrite = canDo(role, 'gerir_passivo');
  const canWriteQueue = canDo(role, 'gerir_liquidez');

  // A data da faixa da seção é o `?data=` da URL: o servidor a lê como a casca a lê.
  const raw = await searchParams;
  const data = typeof raw.data === 'string' ? raw.data : null;
  const { referenceDate } = parseUrlContext({ get: (name) => (name === 'data' ? data : null) });

  return (
    <Suspense fallback={<LoadingSkeleton variant="table" rows={8} />}>
      <LiabilitiesWorkspace
        title={page.label}
        question={page.question}
        canWrite={canWrite}
        canWriteQueue={canWriteQueue}
        asOf={referenceDate}
      />
    </Suspense>
  );
}
