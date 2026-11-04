import { describe, expect, it } from 'vitest';

import { computeVirtualWindow } from '@/shared/utils/virtualWindow';

describe('computeVirtualWindow', () => {
  it('desenha só o que cabe na janela, mais a margem', () => {
    const range = computeVirtualWindow({
      scrollTop: 3600,
      viewportHeight: 360,
      rowHeight: 36,
      rowCount: 10_000,
      overscan: 5,
    });
    expect(range).toEqual({ start: 95, end: 115, offsetTop: 95 * 36, totalHeight: 360_000 });
  });

  it('não passa do começo nem do fim da lista', () => {
    expect(
      computeVirtualWindow({ scrollTop: 0, viewportHeight: 360, rowHeight: 36, rowCount: 4 })
    ).toEqual({ start: 0, end: 4, offsetTop: 0, totalHeight: 144 });
  });

  it('lista vazia não desenha nada', () => {
    expect(
      computeVirtualWindow({ scrollTop: 0, viewportHeight: 360, rowHeight: 36, rowCount: 0 })
    ).toEqual({ start: 0, end: 0, offsetTop: 0, totalHeight: 0 });
  });
});
