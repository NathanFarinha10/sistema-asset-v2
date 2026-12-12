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
  showQuestion = true,
  inlineDate = false,
  children,
}: {
  route: string;
  compact?: boolean;
  /** Sem a pergunta da página embaixo do título (o Organograma não a mostra). */
  showQuestion?: boolean;
  /** A página põe a data de referência no próprio cabeçalho (o empreendimento): a moldura não a repete. */
  inlineDate?: boolean;
  children: ReactNode;
}) {
  const located = findPageByPath(route);
  if (!located) notFound();
  const { page } = located;

  return (
    <div className="flex flex-col gap-6">
      {compact && inlineDate ? null : compact ? (
        <div className="flex justify-end">
          <Suspense>
            <ContextDateControl />
          </Suspense>
        </div>
      ) : (
        <PageHeader
          title={page.label}
          question={showQuestion ? page.question : undefined}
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
