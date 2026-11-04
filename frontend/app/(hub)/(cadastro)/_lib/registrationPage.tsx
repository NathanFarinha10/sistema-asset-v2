import { notFound } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';

import { DraftActions } from '@/shared/components/ui/DraftCard';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { LoadingSkeleton } from '@/shared/components/ui/States';
import { findPageByPath } from '@/shared/config/navigation';

/**
 * Página do Cadastro com dado real: título e pergunta do mapa de navegação, as ações ainda
 * desativadas (os fluxos de escrita entram depois) e o conteúdo, que lê a URL.
 */
export function renderRegistrationPage(route: string, content: ReactNode) {
  const located = findPageByPath(route);
  if (!located) notFound();
  const { page } = located;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={page.label}
        question={page.question}
        actions={page.actions.length > 0 ? <DraftActions actions={page.actions} /> : null}
      />
      <Suspense fallback={<LoadingSkeleton variant="table" rows={8} />}>{content}</Suspense>
    </div>
  );
}
