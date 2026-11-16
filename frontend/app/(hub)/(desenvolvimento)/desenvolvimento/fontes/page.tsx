import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { renderDevPage } from '@/app/(hub)/(desenvolvimento)/_lib/devPage';
import { canDo } from '@/modules/management/auth';
import { SourcesWorkspace } from '@/modules/registration/sources';

/**
 * Painel de Desenvolvimento › Fontes e correspondências (ADR 0005 e 0007; pacote
 * cadastro-mestre). Saiu do Cadastro em 16/11/2026.
 */
export default async function Page() {
  const { role } = await getHubContext();
  return renderDevPage(
    '/desenvolvimento/fontes',
    <SourcesWorkspace
      canEdit={canDo(role, 'editar_cadastro')}
      canReprocess={canDo(role, 'enviar_arquivo')}
    />
  );
}
