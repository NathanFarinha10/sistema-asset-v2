import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { renderDevPage } from '@/app/(hub)/(desenvolvimento)/_lib/devPage';
import { canDo } from '@/modules/management/auth';
import { ClassificationWorkspace } from '@/modules/registration/classifications';

/**
 * Painel de Desenvolvimento › Classificações: classes de ativo, eixos, padrões e regras de mesa
 * (ADR 0012). Saiu do Cadastro em 16/11/2026.
 */
export default async function Page() {
  const { role } = await getHubContext();
  return renderDevPage(
    '/desenvolvimento/classificacoes',
    <ClassificationWorkspace canEdit={canDo(role, 'editar_classificacao')} />
  );
}
