import { notFound, redirect } from 'next/navigation';
import { Suspense } from 'react';
import { z } from 'zod';

import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { FundPage, isFundSubTab, isFundTab } from '@/modules/investment/funds';
import { canDo } from '@/modules/management/auth';
import { LoadingSkeleton } from '@/shared/components/ui/States';

const uuid = z.uuid();

/**
 * A página do fundo: `/operacao/fundos/:id/:aba[/:sub]`. Aba ou sub-aba sem conteúdo ainda
 * não existe; sem sub-aba numa aba que as tem, vale a padrão.
 */
export default async function Page({
  params,
}: {
  params: Promise<{ id: string; aba: string; sub?: string[] }>;
}) {
  const { id, aba, sub = [] } = await params;
  // A aba Cadastro saiu da página do fundo (a ficha mora no Panorama): o endereço antigo segue valendo.
  if (aba === 'cadastro' && uuid.safeParse(id).success) redirect(`/operacao/fundos/${id}/panorama`);
  if (!uuid.safeParse(id).success || !isFundTab(aba) || sub.length > 1) notFound();
  const subTab = sub[0];
  if (subTab !== undefined && !isFundSubTab(aba, subTab)) notFound();

  const { role } = await getHubContext();
  return (
    <Suspense fallback={<LoadingSkeleton variant="page" rows={6} />}>
      <FundPage
        id={id}
        tab={aba}
        subTab={subTab}
        canWriteLiquidity={canDo(role, 'gerir_liquidez')}
        canWriteCompliance={canDo(role, 'gerir_enquadramento')}
        canWriteRisk={canDo(role, 'gerir_risco')}
        canWriteCapital={canDo(role, 'gerir_passivo')}
        canLaunchEvent={canDo(role, 'lancar_evento')}
        canAnnulMovement={canDo(role, 'reconciliar')}
        canEditProvisionAlias={canDo(role, 'editar_cadastro')}
        canEditCostAnchors={canDo(role, 'informar_preco_medio')}
        canEditBenchmark={canDo(role, 'editar_cadastro')}
        canManageStatements={canDo(role, 'gerir_demonstracoes')}
        canManageAgenda={canDo(role, 'gerir_agenda')}
      />
    </Suspense>
  );
}
