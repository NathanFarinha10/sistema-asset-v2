import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { DeskExposureCard } from '@/modules/investment/assets';
import { OpenOperationsCard } from '@/modules/investment/trading';
import { HouseOverview, HouseSummary } from '@/modules/investment/funds';
import { QueueCounters } from '@/modules/task/queues';
import { AtmosphericBand } from '@/shared/components/ui/AtmosphericBand';
import { LoadingSkeleton } from '@/shared/components/ui/States';
import { findPageByPath } from '@/shared/config/navigation';

/**
 * Dashboard Geral › Visão da gestora (pacote dashboard-geral): composição dos contratos públicos
 * dos módulos (ADR 0006). Cada número vem do módulo que o calcula e está no catálogo de métricas.
 */
export default function Page() {
  const located = findPageByPath('/inicio');
  if (!located) notFound();

  return (
    <div className="flex flex-col gap-6">
      {/* O topo do Dashboard Geral é o outro lugar da faixa atmosférica (DESIGN.md). */}
      <AtmosphericBand>
        <p className="micro-cap opacity-80">Dashboard Geral</p>
        {/* No lugar da pergunta da página, o resumo do dia numa frase (pedido de 16/11/2026). */}
        <Suspense fallback={<p className="mt-2 text-heading-lg opacity-80">Carregando…</p>}>
          <HouseSummary />
        </Suspense>
      </AtmosphericBand>
      <Suspense fallback={<LoadingSkeleton variant="figures" />}>
        <HouseOverview />
      </Suspense>
      <div className="grid gap-6 lg:grid-cols-3">
        <Suspense fallback={<LoadingSkeleton variant="table" rows={4} />}>
          <DeskExposureCard />
        </Suspense>
        <QueueCounters />
        <OpenOperationsCard />
      </div>
    </div>
  );
}
