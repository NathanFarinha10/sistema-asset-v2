import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { renderRegistrationPage } from '@/app/(hub)/(cadastro)/_lib/registrationPage';
import { canDo } from '@/modules/management/auth';
import { PeopleCatalog } from '@/modules/registration/people';

/** Cadastro › Pessoas: cotistas, devedores, contrapartes, prestadores e contatos. */
export default async function Page() {
  const { role } = await getHubContext();
  return renderRegistrationPage(
    '/cadastro/pessoas',
    <PeopleCatalog canEdit={canDo(role, 'editar_cadastro')} />,
    { written: true }
  );
}
