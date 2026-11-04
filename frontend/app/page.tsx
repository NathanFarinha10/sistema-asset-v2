import { redirect } from 'next/navigation';

import { AUTH_DISABLED } from '@/modules/management/auth';

export default function RootPage() {
  // Sem autenticação (modo de desenvolvimento) não existe tela de login para onde mandar.
  redirect(AUTH_DISABLED ? '/inicio' : '/login');
}
