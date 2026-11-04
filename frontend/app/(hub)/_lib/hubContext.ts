import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import { AUTH_DISABLED, DEV_SESSION, sessionSchema, type Role } from '@/modules/management/auth';

interface HubSession {
  id: string;
  email: string;
  name: string;
  roles: Role[];
}

export interface HubContext {
  session: HubSession;
  role: Role;
  isAdmin: boolean;
}

// Lê e valida a sessão do hub a partir dos cookies. Redireciona para /login
// quando ausente/inválida. Fonte única do contexto autenticado nas páginas.
export async function getHubContext(): Promise<HubContext> {
  // Desenvolvimento sem autenticação: nenhuma sessão é lida nem exigida.
  if (AUTH_DISABLED) {
    return buildContext(DEV_SESSION, DEV_SESSION.roles[0]);
  }

  const store = await cookies();
  const raw = store.get('hp_session')?.value;
  if (!raw) redirect('/login');

  let session: HubSession;
  try {
    session = sessionSchema.parse(JSON.parse(decodeURIComponent(raw)));
  } catch {
    redirect('/login');
  }

  const role = (store.get('hp_role')?.value as Role | undefined) ?? session.roles[0];
  if (!role) redirect('/login');

  return buildContext(session, role);
}

function buildContext(session: HubSession, role: Role): HubContext {
  return { session, role, isAdmin: role === 'Administrador' };
}
