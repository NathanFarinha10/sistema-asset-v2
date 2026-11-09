import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { canDo } from '@/modules/management/auth';
import { ClassificationWorkspace } from '@/modules/registration/classifications';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { LoadingSkeleton } from '@/shared/components/ui/States';
import { findPageByPath } from '@/shared/config/navigation';

const ROUTE = '/cadastro/classificacoes';

/** Cadastro › Classificações: classes de ativo, eixos, padrões e regras de mesa (ADR 0012). */
export default async function Page() {
  const located = findPageByPath(ROUTE);
  if (!located) notFound();
  const { page } = located;
  const { role } = await getHubContext();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={page.label} question={page.question} />
      <Suspense fallback={<LoadingSkeleton variant="page" rows={6} />}>
        <ClassificationWorkspace canEdit={canDo(role, 'editar_classificacao')} />
      </Suspense>
    </div>
  );
}
