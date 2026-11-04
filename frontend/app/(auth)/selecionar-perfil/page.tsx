import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import { RoleSelection, sessionSchema } from '@/modules/management/auth';

export const metadata = {
  title: 'Selecionar perfil | Highpar Investimentos',
};

export default async function SelectRolePage() {
  const cookieStore = await cookies();
  const raw = cookieStore.get('hp_session')?.value;

  if (!raw) {
    redirect('/login');
  }

  let session;
  try {
    session = sessionSchema.parse(JSON.parse(decodeURIComponent(raw)));
  } catch {
    redirect('/login');
  }

  if (session.roles.length === 1) {
    redirect('/inicio');
  }

  return <RoleSelection userName={session.name} roles={session.roles} />;
}
