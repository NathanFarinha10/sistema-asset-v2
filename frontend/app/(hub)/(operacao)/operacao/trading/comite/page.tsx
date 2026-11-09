import { notFound } from 'next/navigation';

import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { CommitteeWorkspace, NewMinuteButton } from '@/modules/investment/trading';
import { canDo } from '@/modules/management/auth';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { findPageByPath } from '@/shared/config/navigation';
import { todayIso } from '@/shared/lib/urlContext';

const ROUTE = '/operacao/trading/comite';

/** Operação › Trading › Comitê: as atas e a alçada de cada fundo. */
export default async function Page() {
  const located = findPageByPath(ROUTE);
  if (!located) notFound();
  const { page } = located;
  const { role } = await getHubContext();
  const today = todayIso();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={page.label}
        question={page.question}
        actions={canDo(role, 'gerir_comite') ? <NewMinuteButton today={today} /> : null}
      />
      <CommitteeWorkspace canSetLimit={canDo(role, 'definir_alcada')} today={today} />
    </div>
  );
}
