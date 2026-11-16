import type { ReactNode } from 'react';

import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { canAccessDevPanel } from '@/modules/management/auth';
import { NoPermission } from '@/shared/components/ui/States';

/**
 * O Painel de Desenvolvimento (ADR 0009, adendo de 16/11/2026): só o papel Desenvolvimento
 * entra. Quem não tem o papel vê o aviso, e nenhuma página do painel chega a carregar.
 */
export default async function DevPanelLayout({ children }: { children: ReactNode }) {
  const { session } = await getHubContext();
  if (!canAccessDevPanel(session.roles)) {
    return (
      <NoPermission
        title="Você não tem permissão de acesso"
        missing="o papel Desenvolvimento"
        grantedBy="o Administrador, em Gestão › Usuários e Acessos"
      />
    );
  }
  return children;
}
