import { startAgendaScheduler } from '@modules/task/agenda/scheduler';

import { app } from './app';
import { env } from '@shared/config/env';
import { loadExtraHolidays } from '@shared/database/calendarHolidays';

app.listen(env.port, () => {
  console.log(`Server running on http://localhost:${env.port}`);
  console.log(`Docs running on http://localhost:${env.port}/docs`);

  if (env.authDisabled) {
    console.warn(
      '\n' +
        '  ⚠️  AUTENTICAÇÃO DESLIGADA (AUTH_DISABLED=true)\n' +
        `      Toda rota responde como ${env.devUserEmail} (Administrador).\n` +
        '      Uso local apenas — nunca exponha esta porta na rede.\n',
    );
  }

  // Os feriados lançados no Cadastro entram na contagem de dias úteis. A Agenda só começa a
  // sincronizar depois, porque a janela de antecedência conta dias úteis.
  loadExtraHolidays()
    .catch((error: unknown) => {
      console.error(
        'Feriados lançados não carregados:',
        error instanceof Error ? error.message : error,
      );
    })
    .finally(() => {
      startAgendaScheduler();
    });
});
