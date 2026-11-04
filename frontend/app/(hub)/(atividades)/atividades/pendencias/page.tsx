import { renderActivityPage } from '@/app/(hub)/(atividades)/_lib/activityPage';
import { PendencyCatalog } from '@/modules/task/queues';

/** Atividades › Pendências de dados (pacote filas-de-atividades). */
export default function Page() {
  return renderActivityPage('/atividades/pendencias', <PendencyCatalog />);
}
