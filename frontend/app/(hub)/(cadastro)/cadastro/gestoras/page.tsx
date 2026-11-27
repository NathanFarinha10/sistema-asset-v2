import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { renderRegistrationPage } from '@/app/(hub)/(cadastro)/_lib/registrationPage';
import { canDo } from '@/modules/management/auth';
import { ManagerCatalog } from '@/modules/registration/managers';

/** Cadastro › Gestoras: as gestoras dos fundos internos do grupo (27/11/2026). */
export default async function Page() {
  const { role } = await getHubContext();
  return renderRegistrationPage(
    '/cadastro/gestoras',
    <ManagerCatalog canEdit={canDo(role, 'editar_cadastro')} />,
    { written: true }
  );
}
