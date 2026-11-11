import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { renderRegistrationPage } from '@/app/(hub)/(cadastro)/_lib/registrationPage';
import { canDo } from '@/modules/management/auth';
import { IssuerCatalog } from '@/modules/registration/issuers';

/** Cadastro › Emissores e grupos (pacote cadastro-mestre). */
export default async function Page() {
  const { role } = await getHubContext();
  return renderRegistrationPage(
    '/cadastro/emissores',
    <IssuerCatalog canEdit={canDo(role, 'editar_cadastro')} />,
    { written: true }
  );
}
