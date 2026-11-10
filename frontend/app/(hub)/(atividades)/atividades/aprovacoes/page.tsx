import { renderActivityPage } from '@/app/(hub)/(atividades)/_lib/activityPage';
import { ApprovalsWorkspace } from '@/modules/task/approvals';

/** Atividades › Aprovações: o segundo olho (pacote atividades). */
export default function Page() {
  return renderActivityPage('/atividades/aprovacoes', <ApprovalsWorkspace />);
}
