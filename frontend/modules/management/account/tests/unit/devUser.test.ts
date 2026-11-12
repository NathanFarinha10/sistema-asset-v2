import { describe, expect, it } from 'vitest';

import { readDevUser, writeDevUser } from '../../utils/devUser';

describe('usuário de desenvolvimento', () => {
  it('sem o cookie, ou com outro valor, vale o primeiro', () => {
    expect(readDevUser('')).toBe('primeiro');
    expect(readDevUser('tema=escuro; hp_dev_user=qualquer')).toBe('primeiro');
  });

  it('com o cookie em "segundo", vale o segundo', () => {
    expect(readDevUser('tema=escuro; hp_dev_user=segundo')).toBe('segundo');
  });

  it('grava o segundo e apaga para voltar ao primeiro', () => {
    expect(writeDevUser('segundo')).toBe('hp_dev_user=segundo; path=/; samesite=lax');
    expect(writeDevUser('primeiro')).toContain('max-age=0');
    expect(readDevUser(writeDevUser('segundo'))).toBe('segundo');
  });
});
