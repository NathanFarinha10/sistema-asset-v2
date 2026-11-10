import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { renderActivityPage } from '@/app/(hub)/(atividades)/_lib/activityPage';
import { canDo } from '@/modules/management/auth';
import { AgendaWorkspace } from '@/modules/task/agenda';

/** Hoje em São Paulo (AAAA-MM-DD): a Agenda abre no mês corrente. */
const todayInSaoPaulo = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

/** Atividades › Agenda: obrigações, contratos a vencer e liquidações (pacote atividades). */
export default async function Page() {
  const { role } = await getHubContext();
  return renderActivityPage(
    '/atividades/agenda',
    <AgendaWorkspace today={todayInSaoPaulo()} canManage={canDo(role, 'gerir_agenda')} />
  );
}
