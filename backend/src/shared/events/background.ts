import { logger } from '@shared/logger';

/**
 * Trabalho que roda depois de quem o pediu, sem que ele espere: os controles (Enquadramento,
 * Liquidez, Risco) reavaliam os fundos de uma carteira recém-publicada sem atrasar o envio do
 * arquivo. Uma tarefa por vez, na ordem em que chegaram: as avaliações gravam e abrem pendências,
 * e duas ao mesmo tempo disputariam o banco. A falha vai para o log; a tarefa pode ser refeita
 * pelo botão "Avaliar agora", que é idempotente.
 */

let tail: Promise<void> = Promise.resolve();
let pending = 0;

export function runInBackground(label: string, task: () => Promise<unknown>): void {
  pending += 1;
  tail = tail
    .then(async () => {
      const started = Date.now();
      const result = await task();
      logger.info('background_task_done', { label, ms: Date.now() - started, result });
    })
    .catch((error: unknown) => {
      logger.error('background_task_failed', {
        label,
        message: error instanceof Error ? error.message : String(error),
      });
    })
    .finally(() => {
      pending -= 1;
    });
}

/** Para testes e para o desligamento: espera a fila esvaziar. */
export async function backgroundIdle(): Promise<void> {
  while (pending > 0) await tail;
}
