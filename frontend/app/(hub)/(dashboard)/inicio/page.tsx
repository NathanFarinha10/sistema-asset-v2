import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { AssetClassExposureCard } from '@/modules/investment/assets';
import { HouseOverview, HouseSummary } from '@/modules/investment/funds';
import { AtmosphericBand } from '@/shared/components/ui/AtmosphericBand';
import { LoadingSkeleton } from '@/shared/components/ui/States';
import { findPageByPath } from '@/shared/config/navigation';

/**
 * Dashboard Geral › Visão da gestora (pacote dashboard-geral): composição dos contratos públicos
 * dos módulos (ADR 0006). Cada número vem do módulo que o calcula e está no catálogo de métricas.
 * As filas e a esteira moram em Dashboard › Operações; aqui ficam só os números do AUM.
 */
export default function Page() {
  const located = findPageByPath('/inicio');
  if (!located) notFound();

  return (
    <div className="flex flex-col gap-6">
      {/* O topo do Dashboard Geral é o outro lugar da faixa atmosférica (DESIGN.md). */}
      <AtmosphericBand>
        <p className="micro-cap opacity-80">Dashboard</p>
        {/* No lugar da pergunta da página, o resumo do dia numa frase (pedido de 16/11/2026). */}
        <Suspense fallback={<p className="mt-2 text-heading-lg opacity-80">Carregando…</p>}>
          <HouseSummary />
        </Suspense>
      </AtmosphericBand>
      <Suspense fallback={<LoadingSkeleton variant="figures" />}>
        <HouseOverview
          composition={
            <Suspense fallback={<LoadingSkeleton variant="table" rows={4} />}>
              <AssetClassExposureCard />
            </Suspense>
          }
        />
      </Suspense>
    </div>
  );
}
