import { logger } from '@shared/logger';

import { agendaService } from './services/agendaService';

/**
 * A sincronização automática da Agenda (27/11/2026): ninguém precisa mais apertar um botão. O
 * servidor sincroniza ao subir e depois de hora em hora, o que pega a virada do dia e põe na
 * fila da área o vencimento que acabou de entrar na janela de antecedência.
 *
 * A sincronização é idempotente (o mesmo vencimento e o mesmo item nunca se repetem), então rodar
 * a mais, ou em mais de um servidor, não faz mal. O script `npm run agenda:sync` e a rota
 * `POST /task/agenda/sync` continuam para uso manual do administrador.
 */

/** De quanto em quanto tempo o servidor sincroniza a Agenda. */
export const AGENDA_SYNC_INTERVAL_MS = 60 * 60 * 1000;

export interface AgendaSchedulerOptions {
  intervalMs?: number;
  /** Quem sincroniza; só os testes trocam. */
  run?: () => Promise<{ created: number; opened: number }>;
}

/**
 * Sincroniza agora e a cada intervalo. Uma rodada que ainda não terminou não é repetida por cima.
 * O erro vai para o log e não derruba o servidor. Devolve a função que para o agendamento.
 */
export function startAgendaScheduler(options: AgendaSchedulerOptions = {}): () => void {
  const intervalMs = options.intervalMs ?? AGENDA_SYNC_INTERVAL_MS;
  const run = options.run ?? (() => agendaService.sync());
  let running = false;

  const tick = async (): Promise<void> => {
    if (running) return;
    running = true;
    try {
      const result = await run();
      // Só registra quando algo mudou: uma linha por hora sem novidade seria ruído.
      if (result.created > 0 || result.opened > 0) {
        logger.info('agenda_sincronizada', {
          ocorrencias_criadas: result.created,
          itens_abertos: result.opened,
        });
      }
    } catch (error) {
      logger.error('agenda_sincronizacao_falhou', {
        message: error instanceof Error ? error.message : String(error),
      });
    } finally {
      running = false;
    }
  };

  void tick();
  const timer = setInterval(() => void tick(), intervalMs);
  // O agendamento sozinho não mantém o processo vivo.
  timer.unref();
  return () => clearInterval(timer);
}
