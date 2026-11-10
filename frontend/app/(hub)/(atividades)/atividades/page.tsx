import { renderActivityPage } from '@/app/(hub)/(atividades)/_lib/activityPage';
import { MyTasks } from '@/modules/task/queues';

/** Atividades › Minhas tarefas (pacotes filas-de-atividades e atividades). */
export default function Page() {
  return renderActivityPage('/atividades', <MyTasks />);
}
