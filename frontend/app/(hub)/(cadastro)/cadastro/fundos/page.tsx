import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { renderRegistrationPage } from '@/app/(hub)/(cadastro)/_lib/registrationPage';
import { canDo } from '@/modules/management/auth';
import { FundCatalog } from '@/modules/registration/fund-structures';

/** Cadastro › Fundos e classes (pacote cadastro-mestre). */
export default async function Page() {
  const { role } = await getHubContext();
  return renderRegistrationPage(
    '/cadastro/fundos',
    <FundCatalog canEdit={canDo(role, 'editar_cadastro')} />,
    { written: true }
  );
}
