import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import { LoginForm, sessionSchema } from '@/modules/management/auth';

export const metadata = {
  title: 'Login | Highpar Investimentos',
};

export default async function LoginPage() {
  const store = await cookies();
  const raw = store.get('hp_session')?.value;

  // "Manter conectado": com sessão-ponte válida, pula o login e entra direto.
  // (A validade real é controlada pelo cookie httpOnly do backend; se ele
  // expirar, o SessionGuard desloga ao detectar o 401.)
  let target: string | null = null;
  if (raw) {
    try {
      const session = sessionSchema.parse(JSON.parse(decodeURIComponent(raw)));
      if (session.roles.length > 0) {
        const hasActiveRole = !!store.get('hp_role')?.value;
        target = hasActiveRole || session.roles.length === 1 ? '/inicio' : '/selecionar-perfil';
      }
    } catch {
      target = null;
    }
  }
  if (target) redirect(target);

  return <LoginForm />;
}
