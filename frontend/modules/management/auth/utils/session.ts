import type { Role, SessionUser } from '../types/auth.types';

export const SESSION_COOKIE = 'hp_session';
export const ROLE_COOKIE = 'hp_role';

// "Lembrar-me": preferência e e-mail guardados no localStorage.
const REMEMBER_KEY = 'hp_remember';
const EMAIL_KEY = 'hp_remembered_email';

// Com "lembrar-me", os cookies-ponte sobrevivem ao fechamento do navegador;
// sem ele, são cookies de sessão (expiram ao fechar). A sessão real continua
// limitada pelo cookie httpOnly do backend.
const PERSISTENT_MAX_AGE = 60 * 60 * 24 * 30; // 30 dias

function writeCookie(name: string, value: string, persistent: boolean): void {
  const maxAge = persistent ? `; max-age=${PERSISTENT_MAX_AGE}` : '';
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/${maxAge}; SameSite=Lax`;
}

function deleteCookie(name: string): void {
  document.cookie = `${name}=; path=/; max-age=0; SameSite=Lax`;
}

function isPersistent(): boolean {
  if (typeof window === 'undefined') return false;
  return window.localStorage.getItem(REMEMBER_KEY) === '1';
}

// Salva a sessão e registra a preferência de "lembrar-me" (persistência + e-mail).
export function saveSession(session: SessionUser, remember = false): void {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(REMEMBER_KEY, remember ? '1' : '0');
    if (remember) {
      window.localStorage.setItem(EMAIL_KEY, session.email);
    } else {
      window.localStorage.removeItem(EMAIL_KEY);
    }
  }
  writeCookie(SESSION_COOKIE, JSON.stringify(session), remember);
}

// Mantém a mesma persistência escolhida no login ao trocar de perfil.
export function setActiveRole(role: Role): void {
  writeCookie(ROLE_COOKIE, role, isPersistent());
}

export function clearSession(): void {
  deleteCookie(SESSION_COOKIE);
  deleteCookie(ROLE_COOKIE);
  // O e-mail lembrado é mantido propositalmente para pré-preencher o próximo login.
}

// E-mail memorizado para pré-preencher o login (vazio se "lembrar-me" desligado).
export function getRememberedEmail(): string {
  if (typeof window === 'undefined') return '';
  return window.localStorage.getItem(EMAIL_KEY) ?? '';
}
