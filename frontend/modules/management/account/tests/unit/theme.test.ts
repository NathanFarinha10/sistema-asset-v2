import { describe, expect, it } from 'vitest';

import { parseStoredTheme, THEME_INIT_SCRIPT, THEME_STORAGE_KEY } from '../../utils/theme';

describe('tema', () => {
  it('só aceita claro ou escuro; o resto vira claro', () => {
    expect(parseStoredTheme('dark')).toBe('dark');
    expect(parseStoredTheme('light')).toBe('light');
    expect(parseStoredTheme('roxo')).toBe('light');
    expect(parseStoredTheme(null)).toBe('light');
  });

  it('o script de início lê a mesma chave', () => {
    expect(THEME_INIT_SCRIPT).toContain(`localStorage.getItem('${THEME_STORAGE_KEY}')`);
  });
});
