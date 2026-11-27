import { describe, expect, it } from 'vitest';

import { formatFileSize } from '@/shared/utils/file';

describe('tamanho de arquivo', () => {
  it('mostra KB, no mínimo 1, abaixo de 1 MB', () => {
    expect(formatFileSize(0)).toBe('1 KB');
    expect(formatFileSize(300)).toBe('1 KB');
    expect(formatFileSize(2048)).toBe('2 KB');
    expect(formatFileSize(1_048_575)).toBe('1.024 KB');
  });

  it('mostra MB com uma casa, com vírgula decimal', () => {
    expect(formatFileSize(1_048_576)).toBe('1 MB');
    expect(formatFileSize(2_621_440)).toBe('2,5 MB');
    expect(formatFileSize(20 * 1_048_576)).toBe('20 MB');
  });
});
