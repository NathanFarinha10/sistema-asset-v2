import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { CreditList, CreditMethodology } from '@/modules/investment/underlyings';
import { canDo } from '@/modules/management/auth';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { LoadingSkeleton } from '@/shared/components/ui/States';
import { Tabs } from '@/shared/components/ui/Tabs';
import { findPageByPath } from '@/shared/config/navigation';

const ROUTE = '/operacao/ccis';

const VIEWS = [
  { id: 'lista', label: 'CCIs', href: ROUTE },
  { id: 'metodologia', label: 'Metodologia', href: `${ROUTE}?aba=metodologia` },
] as const;

/**
 * Operação › Monitoramento › CCIs: as CCIs que os fundos carregam, com rating e provisão do motor.
 * A aba Metodologia (que morava em Gestão) mostra a metodologia de crédito que o motor usa; a
 * versão nova passa pelo segundo olho.
 */
export default async function Page({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  const located = findPageByPath(ROUTE);
  if (!located) notFound();
  const { page } = located;
  const { aba } = await searchParams;
  const view = aba === 'metodologia' ? 'metodologia' : 'lista';
  const { role } = await getHubContext();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={page.label} question={page.question} />
      <Tabs label="Visões de CCIs" items={[...VIEWS]} activeId={view} />
      {view === 'metodologia' ? (
        <CreditMethodology canManage={canDo(role, 'gerir_credito')} />
      ) : (
        <Suspense fallback={<LoadingSkeleton variant="figures" rows={2} />}>
          <CreditList canSend={canDo(role, 'enviar_arquivo')} />
        </Suspense>
      )}
    </div>
  );
}
