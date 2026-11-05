import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { InviteButton, UsersWorkspace } from '@/modules/management/users';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { EmptyState, LoadingSkeleton } from '@/shared/components/ui/States';
import { findPageByPath } from '@/shared/config/navigation';

const ROUTE = '/gestao/usuarios';

/** Gestão › Usuários e acessos: pessoas, papéis, áreas e a matriz papel × capacidade. */
export default async function Page() {
  const located = findPageByPath(ROUTE);
  if (!located) notFound();
  const { page } = located;
  const { isAdmin } = await getHubContext();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={page.label}
        question={page.question}
        actions={
          isAdmin ? (
            <Suspense fallback={null}>
              <InviteButton />
            </Suspense>
          ) : null
        }
      />
      {isAdmin ? (
        <Suspense fallback={<LoadingSkeleton variant="table" rows={8} />}>
          <UsersWorkspace />
        </Suspense>
      ) : (
        <EmptyState title="Só o Administrador gerencia acessos">
          Para mudar papel, área ou situação de alguém, fale com o Administrador.
        </EmptyState>
      )}
    </div>
  );
}
