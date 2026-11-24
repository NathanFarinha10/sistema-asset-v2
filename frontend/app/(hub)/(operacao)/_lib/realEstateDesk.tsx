import type { ReactNode } from 'react';
import { Suspense } from 'react';
import { notFound } from 'next/navigation';

import { ContextDateControl } from '@/shared/components/ui/ContextDateControl';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { SubTabs, Tabs } from '@/shared/components/ui/Tabs';
import { allPages } from '@/shared/config/navigation';

/** As abas da mesa (arquitetura de páginas › Mesas): Panorama, Carteira e Risco. */
const DESK_TABS = [
  { id: 'panorama', label: 'Panorama' },
  { id: 'carteira', label: 'Carteira' },
  { id: 'risco', label: 'Risco' },
] as const;

/**
 * A casca da mesa de Real Estate: o cabeçalho, as abas da mesa e as ferramentas (Empreendimentos,
 * Books, Organograma), com a data de referência. O conteúdo da aba ou da ferramenta entra por
 * `children`. Diferente das outras mesas, o Panorama e as ferramentas do Real Estate têm conteúdo
 * de verdade (pacote real-estate-equity), e a mesa não é mais rascunho.
 *
 * `active` é o id da aba (`panorama`) ou a rota da ferramenta.
 */
export function RealEstateDeskShell({
  active,
  compact = false,
  children,
}: {
  active: string;
  /** Na página de um empreendimento só fica a data: o caminho e as abas são da própria página. */
  compact?: boolean;
  children: ReactNode;
}) {
  const located = allPages().find(({ page }) => page.desk === 'real-estate');
  if (!located) notFound();
  const { page } = located;

  if (compact) {
    return (
      <div className="flex flex-col gap-6">
        <div className="flex justify-end">
          <Suspense>
            <ContextDateControl />
          </Suspense>
        </div>
        {children}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`Mesa de ${page.label.toLowerCase()}`}
        question={page.question}
        actions={
          <Suspense>
            <ContextDateControl />
          </Suspense>
        }
      />
      <Tabs
        label="Abas da mesa"
        activeId={DESK_TABS.some((tab) => tab.id === active) ? active : ''}
        items={DESK_TABS.map((tab) => ({
          id: tab.id,
          label: tab.label,
          href: tab.id === 'panorama' ? page.route : `${page.route}/${tab.id}`,
        }))}
      />
      {page.tools && page.tools.length > 0 ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="micro-cap text-ink-mute">Ferramentas</span>
          <SubTabs
            label="Ferramentas da mesa"
            activeId={active}
            items={page.tools.map((tool) => ({
              id: tool.route,
              label: tool.label,
              href: tool.route,
            }))}
          />
        </div>
      ) : null}
      {children}
    </div>
  );
}
