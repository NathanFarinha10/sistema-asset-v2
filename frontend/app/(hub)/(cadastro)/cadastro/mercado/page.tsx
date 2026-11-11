import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { renderRegistrationPage } from '@/app/(hub)/(cadastro)/_lib/registrationPage';
import { canDo } from '@/modules/management/auth';
import { MarketReferencesWorkspace } from '@/modules/registration/market-references';

/** Cadastro › Índices, curvas e calendários (ADR 0005 e 0008). */
export default async function Page() {
  const { role } = await getHubContext();
  return renderRegistrationPage(
    '/cadastro/mercado',
    <MarketReferencesWorkspace
      canEdit={canDo(role, 'editar_cadastro')}
      canCollect={canDo(role, 'coletar_mercado')}
    />,
    { written: true }
  );
}
