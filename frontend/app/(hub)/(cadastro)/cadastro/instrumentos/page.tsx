import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { renderRegistrationPage } from '@/app/(hub)/(cadastro)/_lib/registrationPage';
import { canDo } from '@/modules/management/auth';
import { InstrumentCatalog } from '@/modules/registration/instruments';

/** Cadastro › Instrumentos (pacote cadastro-mestre). */
export default async function Page() {
  const { role } = await getHubContext();
  return renderRegistrationPage(
    '/cadastro/instrumentos',
    <InstrumentCatalog canEdit={canDo(role, 'editar_cadastro')} />,
    { written: true }
  );
}
