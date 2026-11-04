import { redirect } from 'next/navigation';

import { DESKS } from '@/shared/config/navigation';

export default function Page() {
  redirect(`/operacao/mesas/${DESKS[0].id}`);
}
