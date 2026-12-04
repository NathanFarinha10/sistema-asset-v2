import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { renderRegistrationPage } from '@/app/(hub)/(cadastro)/_lib/registrationPage';
import { canDo } from '@/modules/management/auth';
import { ProviderCatalog } from '@/modules/registration/providers';

/** Cadastro › Prestadores: quem presta serviço aos fundos, pelo CNPJ (4/12/2026). */
export default async function Page() {
  const { role } = await getHubContext();
  return renderRegistrationPage(
    '/cadastro/prestadores',
    <ProviderCatalog canEdit={canDo(role, 'editar_cadastro')} />,
    { written: true }
  );
}
