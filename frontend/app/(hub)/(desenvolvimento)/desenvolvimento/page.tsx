import { redirect } from 'next/navigation';

import { DEV_PANEL } from '@/shared/config/navigation';

/** A entrada do Painel de Desenvolvimento abre a primeira página dele. */
export default function Page() {
  redirect(DEV_PANEL.entryRoute);
}
