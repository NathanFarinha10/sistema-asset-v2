import { describe, expect, it } from 'vitest';

import { backgroundIdle, runInBackground } from './background';

describe('trabalho em segundo plano', () => {
  it('roda uma tarefa por vez, na ordem em que chegaram', async () => {
    const order: string[] = [];
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    runInBackground('a', async () => {
      order.push('a:início');
      await wait(20);
      order.push('a:fim');
    });
    runInBackground('b', async () => {
      order.push('b:início');
      order.push('b:fim');
    });
    await backgroundIdle();
    expect(order).toEqual(['a:início', 'a:fim', 'b:início', 'b:fim']);
  });

  it('a falha de uma tarefa não impede a seguinte', async () => {
    let ran = false;
    runInBackground('falha', async () => {
      throw new Error('quebrou');
    });
    runInBackground('depois', async () => {
      ran = true;
    });
    await backgroundIdle();
    expect(ran).toBe(true);
  });
});
