import { z } from 'zod';

export const THEME_STORAGE_KEY = 'hp-theme';

export const themeSchema = z.enum(['light', 'dark']);
export type Theme = z.infer<typeof themeSchema>;

/** Lê a preferência guardada. Valor ausente ou estranho vira o tema claro. */
export function parseStoredTheme(raw: string | null | undefined): Theme {
  const parsed = themeSchema.safeParse(raw);
  return parsed.success ? parsed.data : 'light';
}

export function readTheme(): Theme {
  try {
    return parseStoredTheme(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return 'light';
  }
}

/** Aplica o tema ao <html> e guarda a preferência, quando o navegador deixa. */
export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Sem armazenamento (janela privada, bloqueio): o tema vale só para esta página.
  }
}

/**
 * Script que roda antes da primeira pintura, para a tela não piscar no tema errado.
 * Repete a regra de `parseStoredTheme`: só "dark" liga o escuro.
 */
export const THEME_INIT_SCRIPT = `try{if(localStorage.getItem('${THEME_STORAGE_KEY}')==='dark'){document.documentElement.dataset.theme='dark'}}catch(e){}`;
