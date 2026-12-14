import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { OpinionPage } from '@/modules/investment/trading';
import { canDo } from '@/modules/management/auth';

/** Operação › Trading › Comitê e Pareceres › Parecer do gestor. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { role } = await getHubContext();
  return (
    <OpinionPage
      id={id}
      canSign={canDo(role, 'assinar_parecer_gestor')}
      canRequest={canDo(role, 'solicitar_parecer_gestor')}
    />
  );
}
