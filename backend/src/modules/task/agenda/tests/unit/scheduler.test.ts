import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AGENDA_SYNC_INTERVAL_MS, startAgendaScheduler } from '../../scheduler';

describe('sincronização automática da Agenda', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('sincroniza ao subir e depois a cada intervalo', async () => {
    const run = vi.fn().mockResolvedValue({ created: 0, opened: 0 });
    const stop = startAgendaScheduler({ run });
    await vi.advanceTimersByTimeAsync(0);
    expect(run).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(AGENDA_SYNC_INTERVAL_MS);
    expect(run).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(AGENDA_SYNC_INTERVAL_MS);
    expect(run).toHaveBeenCalledTimes(3);
    stop();
  });

  it('para quando mandam parar', async () => {
    const run = vi.fn().mockResolvedValue({ created: 0, opened: 0 });
    const stop = startAgendaScheduler({ run, intervalMs: 1000 });
    await vi.advanceTimersByTimeAsync(0);
    stop();
    await vi.advanceTimersByTimeAsync(5000);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('não começa outra rodada por cima da que ainda não terminou', async () => {
    let finish: () => void = () => undefined;
    const run = vi.fn(
      () =>
        new Promise<{ created: number; opened: number }>((resolve) => {
          finish = () => resolve({ created: 0, opened: 0 });
        }),
    );
    const stop = startAgendaScheduler({ run, intervalMs: 1000 });
    await vi.advanceTimersByTimeAsync(3500);
    expect(run).toHaveBeenCalledTimes(1);

    finish();
    await vi.advanceTimersByTimeAsync(1000);
    expect(run).toHaveBeenCalledTimes(2);
    stop();
  });

  it('o erro vai para o log e a próxima rodada acontece', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const run = vi
      .fn()
      .mockRejectedValueOnce(new Error('banco fora do ar'))
      .mockResolvedValue({ created: 0, opened: 0 });
    const stop = startAgendaScheduler({ run, intervalMs: 1000 });
    await vi.advanceTimersByTimeAsync(0);
    expect(error).toHaveBeenCalledTimes(1);
    expect(String(error.mock.calls[0][0])).toContain('agenda_sincronizacao_falhou');
    expect(String(error.mock.calls[0][0])).toContain('banco fora do ar');

    await vi.advanceTimersByTimeAsync(1000);
    expect(run).toHaveBeenCalledTimes(2);
    stop();
  });

  it('registra só quando algo mudou', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const run = vi
      .fn()
      .mockResolvedValueOnce({ created: 0, opened: 0 })
      .mockResolvedValueOnce({ created: 3, opened: 1 });
    const stop = startAgendaScheduler({ run, intervalMs: 1000 });
    await vi.advanceTimersByTimeAsync(0);
    expect(log).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1000);
    expect(log).toHaveBeenCalledTimes(1);
    expect(String(log.mock.calls[0][0])).toContain('"ocorrencias_criadas":3');
    stop();
  });
});
