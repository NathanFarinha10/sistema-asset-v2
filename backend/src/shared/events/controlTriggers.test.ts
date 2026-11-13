import { describe, expect, it, vi } from 'vitest';

vi.mock('@shared/database/publishedPortfolios', () => ({
  fundsPublishedByRun: vi.fn(async (runId: string) =>
    runId === 'com-carteira' ? ['f1', 'f2'] : [],
  ),
}));

import { backgroundIdle } from './background';
import { evaluateOnPublishedPortfolios, PUBLISHED_TRIGGER } from './controlTriggers';
import { domainEvents } from './domainEvents';

describe('avaliação automática dos controles', () => {
  it('a execução que publicou carteiras dispara a avaliação dos fundos dela, sem esperar', async () => {
    const calls: { fundIds: string[]; trigger: string }[] = [];
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    evaluateOnPublishedPortfolios('teste', async (fundIds, trigger) => {
      await gate;
      calls.push({ fundIds, trigger });
    });

    // Quem publica o evento não espera a avaliação terminar.
    await domainEvents.emit('ingestao.execucao_concluida', { runId: 'com-carteira', fileId: 'x' });
    expect(calls).toEqual([]);

    release();
    await backgroundIdle();
    expect(calls).toEqual([{ fundIds: ['f1', 'f2'], trigger: PUBLISHED_TRIGGER }]);
  });

  it('a execução sem carteira publicada não dispara nada', async () => {
    const evaluate = vi.fn(async () => undefined);
    evaluateOnPublishedPortfolios('teste-vazio', evaluate);
    await domainEvents.emit('ingestao.execucao_concluida', { runId: 'recusada', fileId: 'y' });
    await backgroundIdle();
    expect(evaluate).not.toHaveBeenCalled();
  });
});
