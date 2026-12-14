import { notFound } from 'next/navigation';

import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import {
  CommitteeWorkspace,
  NewMinuteButton,
  RequestOpinionButton,
} from '@/modules/investment/trading';
import { canDo } from '@/modules/management/auth';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { findPageByPath } from '@/shared/config/navigation';
import { todayIso } from '@/shared/lib/urlContext';

const ROUTE = '/operacao/trading/comite';

/** Operação › Trading › Comitê e Pareceres: as atas e os pareceres do gestor, por fundo. */
export default async function Page() {
  const located = findPageByPath(ROUTE);
  if (!located) notFound();
  const { page } = located;
  const { role } = await getHubContext();
  const today = todayIso();
  const canManage = canDo(role, 'gerir_comite');
  const canAsk = canDo(role, 'solicitar_parecer_gestor');
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={page.label}
        question={page.question}
        actions={
          <>
            {canAsk ? <RequestOpinionButton origin={{ kind: 'fund' }} variant="secondary" /> : null}
            {canManage ? <NewMinuteButton today={today} /> : null}
          </>
        }
      />
      <CommitteeWorkspace />
    </div>
  );
}
