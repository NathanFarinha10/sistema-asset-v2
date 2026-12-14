import { getHubContext } from '@/app/(hub)/_lib/hubContext';
import { OperationPage } from '@/modules/investment/trading';
import { canDo } from '@/modules/management/auth';
import { todayIso } from '@/shared/lib/urlContext';

/** Operação › Trading › Operação: as etapas, a trilha e a próxima ação. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { role } = await getHubContext();
  return (
    <OperationPage
      id={id}
      today={todayIso()}
      permissions={{
        analise: canDo(role, 'esteira_analisar'),
        pretrade: canDo(role, 'esteira_pretrade'),
        aprovacao: canDo(role, 'esteira_aprovar'),
        ordem: canDo(role, 'esteira_ordem'),
        conferencia: canDo(role, 'esteira_conferir'),
        cancelar: canDo(role, 'esteira_solicitar'),
        pedirParecer: canDo(role, 'solicitar_parecer_gestor'),
      }}
    />
  );
}
