import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { renderRegistrationPage } from '@/app/(hub)/(cadastro)/_lib/registrationPage';
import { canDo } from '@/modules/management/auth';
import { SourcesWorkspace } from '@/modules/registration/sources';

/** Cadastro › Fontes e correspondências (ADR 0005 e 0007; pacote cadastro-mestre). */
export default async function Page() {
  const { role } = await getHubContext();
  return renderRegistrationPage(
    '/cadastro/fontes',
    <SourcesWorkspace
      canEdit={canDo(role, 'editar_cadastro')}
      canReprocess={canDo(role, 'enviar_arquivo')}
    />,
    { written: true }
  );
}
