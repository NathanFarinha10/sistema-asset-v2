import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { FundRegistry } from '@/app/(hub)/(cadastro)/_components/FundRegistry';
import { renderRegistrationPage } from '@/app/(hub)/(cadastro)/_lib/registrationPage';
import { canDo } from '@/modules/management/auth';

/** Cadastro › Fundos (pacote cadastro-mestre), com o PL de cada fundo (27/11/2026). */
export default async function Page() {
  const { role } = await getHubContext();
  return renderRegistrationPage(
    '/cadastro/fundos',
    <FundRegistry canEdit={canDo(role, 'editar_cadastro')} />,
    { written: true }
  );
}
