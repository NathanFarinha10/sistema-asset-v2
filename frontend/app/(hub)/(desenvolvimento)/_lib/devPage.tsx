import { notFound } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';

import { PageHeader } from '@/shared/components/ui/PageHeader';
import { LoadingSkeleton } from '@/shared/components/ui/States';
import { findDevPageByPath } from '@/shared/config/navigation';

/** Página do Painel de Desenvolvimento: título e pergunta do mapa e o conteúdo, que lê a URL. */
export function renderDevPage(route: string, content: ReactNode) {
  const page = findDevPageByPath(route);
  if (!page) notFound();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={page.label} question={page.question} />
      <Suspense fallback={<LoadingSkeleton variant="table" rows={8} />}>{content}</Suspense>
    </div>
  );
}
