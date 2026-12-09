import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { AssetClassEvolutionCard, AssetClassExposureCard } from '@/modules/investment/assets';
import { isManagerKey, isManagerTab, ManagerPage } from '@/modules/investment/funds';
import { canDo } from '@/modules/management/auth';
import { ManagerDocuments } from '@/modules/registration/managers';
import { LoadingSkeleton } from '@/shared/components/ui/States';

/**
 * A página da gestora: `/operacao/gestoras/:id/:aba`, com o CNPJ (14 dígitos) ou `nao_informada`
 * no lugar do id. Aba sem conteúdo ainda não existe. A casca junta os módulos: a exposição por
 * classe de ativo vem de Ativos e os documentos, do Cadastro (um módulo não lê o outro).
 */
export default async function Page({
  params,
}: {
  params: Promise<{ id: string; aba: string; sub?: string[] }>;
}) {
  const { id, aba, sub = [] } = await params;
  if (!isManagerKey(id) || !isManagerTab(aba) || sub.length > 0) notFound();
  const { role } = await getHubContext();
  return (
    <Suspense fallback={<LoadingSkeleton variant="page" rows={6} />}>
      <ManagerPage
        id={id}
        tab={aba}
        ExposureCard={AssetClassExposureCard}
        ExposureEvolution={AssetClassEvolutionCard}
        documents={<ManagerDocuments cnpj={id} canEdit={canDo(role, 'editar_cadastro')} />}
      />
    </Suspense>
  );
}
