import { notFound } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';

import { PageHeader } from '@/shared/components/ui/PageHeader';
import { LoadingSkeleton } from '@/shared/components/ui/States';
import { findPageByPath } from '@/shared/config/navigation';

/**
 * Página de Atividades com dado real: título do mapa de navegação e o conteúdo, que lê a URL.
 * Sem a pergunta no cabeçalho (pedido do usuário de 16/11/2026). As ações (puxar, resolver)
 * ficam no item, não no cabeçalho.
 */
export function renderActivityPage(route: string, content: ReactNode) {
  const located = findPageByPath(route);
  if (!located) notFound();
  const { page } = located;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={page.label} />
      <Suspense fallback={<LoadingSkeleton variant="table" rows={8} />}>{content}</Suspense>
    </div>
  );
}
