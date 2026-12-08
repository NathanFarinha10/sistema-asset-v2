import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { AuditTrail } from '@/modules/management/audit';
import { canDo } from '@/modules/management/auth';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { EmptyState, LoadingSkeleton } from '@/shared/components/ui/States';
import { findPageByPath } from '@/shared/config/navigation';

const ROUTE = '/gestao/auditoria';

/** Gestão › Auditoria: a trilha do que cada pessoa fez e de quando entrou (só leitura). */
export default async function Page() {
  const located = findPageByPath(ROUTE);
  if (!located) notFound();
  const { page } = located;
  const { role } = await getHubContext();
  const allowed = canDo(role, 'ver_auditoria');
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={page.label} question={page.question} />
      {allowed ? (
        <Suspense fallback={<LoadingSkeleton variant="table" rows={8} />}>
          <AuditTrail />
        </Suspense>
      ) : (
        <EmptyState title="A trilha de auditoria é restrita">
          Só o Administrador e o Diretor de risco e compliance podem ver quem fez o quê.
        </EmptyState>
      )}
    </div>
  );
}
