import { afterEach, describe, expect, it, vi } from 'vitest';

import { todayInSaoPaulo } from './saoPauloDate';

describe('todayInSaoPaulo', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('devolve a data no formato YYYY-MM-DD', () => {
    expect(todayInSaoPaulo()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('usa o dia do calendário em São Paulo, não o dia UTC', () => {
    // 2026-07-29 00:30 UTC = 2026-07-28 21:30 em São Paulo (UTC-3).
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-07-29T00:30:00.000Z'));

    expect(todayInSaoPaulo()).toBe('2026-07-28');
  });

  it('avança para o dia seguinte quando São Paulo já virou', () => {
    // 2026-07-28 04:00 UTC = 2026-07-28 01:00 em São Paulo (mesmo dia).
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-07-28T04:00:00.000Z'));

    expect(todayInSaoPaulo()).toBe('2026-07-28');
  });
});
