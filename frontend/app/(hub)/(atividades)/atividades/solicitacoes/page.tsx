import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { renderActivityPage } from '@/app/(hub)/(atividades)/_lib/activityPage';
import { canDo } from '@/modules/management/auth';
import { RequestsWorkspace } from '@/modules/task/requests';

/** Atividades › Solicitações: pedidos de outras áreas e de fora (pacote atividades). */
export default async function Page() {
  const { role } = await getHubContext();
  return renderActivityPage(
    '/atividades/solicitacoes',
    <RequestsWorkspace canManage={canDo(role, 'gerir_solicitacoes')} />
  );
}
