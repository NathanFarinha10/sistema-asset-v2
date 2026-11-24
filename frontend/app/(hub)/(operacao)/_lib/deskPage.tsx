import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { RealEstateDeskShell } from '@/app/(hub)/(operacao)/_lib/realEstateDesk';
import { EquityDashboard } from '@/modules/investment/real-estate-equity';
import { DraftActions, DraftCard } from '@/shared/components/ui/DraftCard';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { Pill } from '@/shared/components/ui/Pill';
import { SubTabs, Tabs } from '@/shared/components/ui/Tabs';
import { allPages } from '@/shared/config/navigation';

// Toda mesa tem as mesmas três abas (arquitetura de páginas › Mesas).
const DESK_TABS = [
  {
    id: 'panorama',
    label: 'Panorama',
    content: 'Situação da mesa: números-chave, alertas e o que mudou.',
  },
  { id: 'carteira', label: 'Carteira', content: 'Ativos e lastros da mesa, como lista-grade.' },
  { id: 'risco', label: 'Risco', content: 'Limites da mesa e consumo de cada um.' },
];

/** `/operacao/mesas/:mesa[/:aba-ou-ferramenta]`: o espaço de trabalho de uma mesa. */
export async function renderDeskPage(params: Promise<{ mesa: string; sub?: string[] }>) {
  const { mesa, sub = [] } = await params;
  const located = allPages().find(({ page }) => page.desk === mesa);
  if (!located || sub.length > 1) notFound();
  const { page } = located;

  const segment = sub[0] ?? 'panorama';
  const tab = DESK_TABS.find((item) => item.id === segment);
  const tool = page.tools?.find((item) => item.route === `${page.route}/${segment}`);
  if (!tab && !tool) notFound();

  // A mesa de Real Estate tem conteúdo de verdade (pacote real-estate-equity): o Panorama é o
  // dashboard do Equity, e as ferramentas têm página própria. Carteira e Risco seguem rascunho.
  if (mesa === 'real-estate' && tab) {
    return (
      <RealEstateDeskShell active={tab.id}>
        {tab.id === 'panorama' ? (
          <Suspense>
            <EquityDashboard />
          </Suspense>
        ) : (
          <DraftCard title="O que esta aba vai mostrar" content={tab.content} />
        )}
      </RealEstateDeskShell>
    );
  }
  if (mesa === 'real-estate') notFound();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`Mesa de ${page.label.toLowerCase()}`}
        question={page.question}
        badges={<Pill tone="gold">Rascunho</Pill>}
        actions={<DraftActions actions={['Nova operação']} />}
      />
      <Tabs
        label="Abas da mesa"
        activeId={tab?.id ?? ''}
        items={DESK_TABS.map((item) => ({
          id: item.id,
          label: item.label,
          href: item.id === 'panorama' ? page.route : `${page.route}/${item.id}`,
        }))}
      />
      {page.tools && page.tools.length > 0 ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="micro-cap text-ink-mute">Ferramentas</span>
          <SubTabs
            label="Ferramentas da mesa"
            activeId={tool?.route ?? ''}
            items={page.tools.map((item) => ({
              id: item.route,
              label: item.label,
              href: item.route,
            }))}
          />
        </div>
      ) : null}
      <DraftCard
        title={
          tool ? `${tool.label}: o que esta ferramenta vai mostrar` : 'O que esta aba vai mostrar'
        }
        content={
          tool
            ? `Ferramenta da mesa, descrita em docs/referencia/arquitetura-de-paginas.md › Mesas. Entra pelo protocolo de migração.`
            : (tab?.content ?? '')
        }
      />
    </div>
  );
}
