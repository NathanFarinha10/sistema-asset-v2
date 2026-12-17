import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { AssetClassEvolutionCard, AssetClassExposureCard } from '@/modules/investment/assets';
import {
  isManagerKey,
  isManagerSubTab,
  isManagerTab,
  ManagerPage,
} from '@/modules/investment/funds';
import { canDo } from '@/modules/management/auth';
import { LoadingSkeleton } from '@/shared/components/ui/States';

/**
 * A página da gestora: `/operacao/gestoras/:id/:aba`, com o CNPJ (14 dígitos) ou `nao_informada`
 * no lugar do id; a Governança tem as sub-abas Agenda e Histórico. Aba sem conteúdo ainda não
 * existe. A casca junta os módulos: a exposição por classe de ativo vem de Ativos.
 */
export default async function Page({
  params,
}: {
  params: Promise<{ id: string; aba: string; sub?: string[] }>;
}) {
  const { id, aba, sub = [] } = await params;
  if (!isManagerKey(id) || !isManagerTab(aba) || sub.length > 1) notFound();
  const subTab = sub[0];
  if (subTab !== undefined && !isManagerSubTab(aba, subTab)) notFound();
  const { role } = await getHubContext();
  return (
    <Suspense fallback={<LoadingSkeleton variant="page" rows={6} />}>
      <ManagerPage
        id={id}
        tab={aba}
        subTab={subTab}
        canManageAgenda={canDo(role, 'gerir_agenda')}
        ExposureCard={AssetClassExposureCard}
        ExposureEvolution={AssetClassEvolutionCard}
      />
    </Suspense>
  );
}
