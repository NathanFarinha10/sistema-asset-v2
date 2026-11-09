import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { MinutePage } from '@/modules/investment/trading';
import { canDo } from '@/modules/management/auth';

/** Operação › Trading › Comitê › Ata. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { role } = await getHubContext();
  return <MinutePage id={id} canManage={canDo(role, 'gerir_comite')} />;
}
