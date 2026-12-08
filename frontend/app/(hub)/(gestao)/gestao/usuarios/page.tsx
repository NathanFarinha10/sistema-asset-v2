import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import {
  InviteButton,
  RoleEditMatrix,
  RoleViewMatrix,
  UsersWorkspace,
} from '@/modules/management/users';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { EmptyState, LoadingSkeleton } from '@/shared/components/ui/States';
import { Tabs } from '@/shared/components/ui/Tabs';
import { findPageByPath } from '@/shared/config/navigation';

const ROUTE = '/gestao/usuarios';

const VIEWS = [
  { id: 'pessoas', label: 'Pessoas', href: ROUTE },
  { id: 'edicao', label: 'Edição por papel', href: `${ROUTE}?aba=edicao` },
  { id: 'visualizacao', label: 'Visualização por papel', href: `${ROUTE}?aba=visualizacao` },
] as const;

type ViewId = (typeof VIEWS)[number]['id'];

const parseView = (aba: string | undefined): ViewId =>
  VIEWS.find((view) => view.id === aba)?.id ?? 'pessoas';

/**
 * Gestão › Usuários e acessos: as pessoas (papéis, áreas, exceções de permissão) e, por papel, o
 * que cada um edita e o que cada um vê. Só o Administrador abre.
 */
export default async function Page({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  const located = findPageByPath(ROUTE);
  if (!located) notFound();
  const { page } = located;
  const { isAdmin } = await getHubContext();
  const view = parseView((await searchParams).aba);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={page.label}
        question={page.question}
        actions={
          isAdmin && view === 'pessoas' ? (
            <Suspense fallback={null}>
              <InviteButton />
            </Suspense>
          ) : null
        }
      />
      {isAdmin ? (
        <>
          <Tabs label="Visões de Usuários e Acessos" items={[...VIEWS]} activeId={view} />
          <Suspense fallback={<LoadingSkeleton variant="table" rows={8} />}>
            {view === 'edicao' ? (
              <RoleEditMatrix />
            ) : view === 'visualizacao' ? (
              <RoleViewMatrix />
            ) : (
              <UsersWorkspace />
            )}
          </Suspense>
        </>
      ) : (
        <EmptyState title="Só o Administrador gerencia acessos">
          Para mudar papel, área ou situação de alguém, fale com o Administrador.
        </EmptyState>
      )}
    </div>
  );
}
