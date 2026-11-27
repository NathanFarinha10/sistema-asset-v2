import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { renderRegistrationPage } from '@/app/(hub)/(cadastro)/_lib/registrationPage';
import { ManagerRegistry } from '@/app/(hub)/(cadastro)/_components/ManagerRegistry';
import { canDo } from '@/modules/management/auth';

/** Cadastro › Gestoras: as gestoras dos fundos internos do grupo, com o PL (27/11/2026). */
export default async function Page() {
  const { role } = await getHubContext();
  return renderRegistrationPage(
    '/cadastro/gestoras',
    <ManagerRegistry canEdit={canDo(role, 'editar_cadastro')} />,
    { written: true }
  );
}
