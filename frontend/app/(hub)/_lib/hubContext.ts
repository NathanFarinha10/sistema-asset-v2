import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import {
  AUTH_DISABLED,
  DEV_USER_COOKIE,
  devSessionFor,
  sessionSchema,
  type Role,
} from '@/modules/management/auth';
import {
  loadRequestAccess,
  type RequestAccess,
} from '@/modules/management/auth/server/requestAccess';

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
  /** O que o papel ativo pode editar e ver, com os ajustes do Administrador. */
  access: RequestAccess;
}

// Lê e valida a sessão do hub a partir dos cookies. Redireciona para /login
// quando ausente/inválida. Fonte única do contexto autenticado nas páginas.
export async function getHubContext(): Promise<HubContext> {
  // Desenvolvimento sem autenticação: nenhuma sessão é lida nem exigida.
  // O cookie só escolhe entre os dois usuários fixos (para testar o segundo olho).
  if (AUTH_DISABLED) {
    const dev = devSessionFor((await cookies()).get(DEV_USER_COOKIE)?.value);
    return buildContext(dev, dev.roles[0]);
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

async function buildContext(session: HubSession, role: Role): Promise<HubContext> {
  const access = await loadRequestAccess(role);
  return { session, role, isAdmin: role === 'Administrador', access };
}
