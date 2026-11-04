import { renderActivityPage } from '@/app/(hub)/(atividades)/_lib/activityPage';
import { QueueBoard } from '@/modules/task/queues';

/** Atividades › Filas por área (pacote filas-de-atividades). */
export default function Page() {
  return renderActivityPage('/atividades/filas', <QueueBoard />);
}
