/**
 * Sincroniza a Agenda (pacote atividades): cria as ocorrências das obrigações até o horizonte e
 * abre na fila da área dona as que entraram na janela de antecedência. Idempotente. O servidor
 * já faz isso sozinho, ao subir e de hora em hora; o script é para rodar à mão.
 *
 * Uso (com o banco no ar):
 *   npm run agenda:sync
 */
import { agendaService } from '../../src/modules/task/agenda/services/agendaService';
import { loadExtraHolidays } from '../../src/shared/database/calendarHolidays';
import { prisma } from '../../src/shared/database/prisma';

async function main(): Promise<void> {
  await loadExtraHolidays();
  const r = await agendaService.sync();
  console.log(`Ocorrências criadas: ${r.created}. Itens abertos na fila: ${r.opened}.`);
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
