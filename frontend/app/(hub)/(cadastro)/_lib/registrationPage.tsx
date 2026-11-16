import { notFound } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';

import { DraftActions } from '@/shared/components/ui/DraftCard';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { LoadingSkeleton } from '@/shared/components/ui/States';
import { findPageByPath } from '@/shared/config/navigation';

/**
 * Página do Cadastro com dado real: título do mapa de navegação (sem a pergunta, pedido do
 * usuário de 16/11/2026), as ações ainda
 * desativadas enquanto a página não tem os fluxos de escrita, e o conteúdo, que lê a URL.
 */
export function renderRegistrationPage(
  route: string,
  content: ReactNode,
  /** A página já tem os fluxos de escrita: as ações do mapa não aparecem desativadas. */
  options: { written?: boolean } = {}
) {
  const located = findPageByPath(route);
  if (!located) notFound();
  const { page } = located;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={page.label}
        actions={
          !options.written && page.actions.length > 0 ? (
            <DraftActions actions={page.actions} />
          ) : null
        }
      />
      <Suspense fallback={<LoadingSkeleton variant="table" rows={8} />}>{content}</Suspense>
    </div>
  );
}
