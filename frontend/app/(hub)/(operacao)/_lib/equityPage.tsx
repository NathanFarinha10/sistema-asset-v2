import type { ReactNode } from 'react';
import { Suspense } from 'react';
import { notFound } from 'next/navigation';

import { ContextDateControl } from '@/shared/components/ui/ContextDateControl';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { findPageByPath } from '@/shared/config/navigation';

/**
 * A moldura das páginas do Real Estate Equity (Operação › Monitoramento): o cabeçalho com a
 * pergunta da página e a data de referência. A troca de visão (Real Estate Equity ·
 * Empreendimentos · Books · Organograma) vem da casca, pelo `dentroDe` do navegacao.json.
 *
 * Com `compact`, só a data: a página de um empreendimento tem o próprio cabeçalho e as próprias abas.
 */
export function EquityPageFrame({
  route,
  compact = false,
  children,
}: {
  route: string;
  compact?: boolean;
  children: ReactNode;
}) {
  const located = findPageByPath(route);
  if (!located) notFound();
  const { page } = located;

  return (
    <div className="flex flex-col gap-6">
      {compact ? (
        <div className="flex justify-end">
          <Suspense>
            <ContextDateControl />
          </Suspense>
        </div>
      ) : (
        <PageHeader
          title={page.label}
          question={page.question}
          actions={
            <Suspense>
              <ContextDateControl />
            </Suspense>
          }
        />
      )}
      {children}
    </div>
  );
}
