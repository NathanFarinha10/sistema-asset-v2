import { notFound } from 'next/navigation';

import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { CreditMethodology } from '@/modules/investment/underlyings';
import { canDo } from '@/modules/management/auth';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { findPageByPath } from '@/shared/config/navigation';

const ROUTE = '/gestao/metodologias';

/**
 * Gestão › Metodologias: hoje, a de crédito (rating, elegibilidade e régua de provisão). A versão
 * nova passa pelo segundo olho. As demais (stress, preços, alçadas) entram quando migrarem.
 */
export default async function Page() {
  const located = findPageByPath(ROUTE);
  if (!located) notFound();
  const { page } = located;
  const { role } = await getHubContext();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={page.label} question={page.question} />
      <CreditMethodology canManage={canDo(role, 'gerir_credito')} />
    </div>
  );
}
