import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { renderDevPage } from '@/app/(hub)/(desenvolvimento)/_lib/devPage';
import { canDo } from '@/modules/management/auth';
import { MarketReferencesWorkspace } from '@/modules/registration/market-references';

/**
 * Painel de Desenvolvimento › Índices, curvas e calendários (ADR 0005 e 0008). Saiu do Cadastro
 * em 16/11/2026.
 */
export default async function Page() {
  const { role } = await getHubContext();
  return renderDevPage(
    '/desenvolvimento/mercado',
    <MarketReferencesWorkspace
      canEdit={canDo(role, 'editar_cadastro')}
      canCollect={canDo(role, 'coletar_mercado')}
    />
  );
}
