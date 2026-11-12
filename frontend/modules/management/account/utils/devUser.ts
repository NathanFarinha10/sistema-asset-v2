import { DEV_SECOND_USER, DEV_USER_COOKIE } from '@/modules/management/auth';

export type DevUserChoice = 'primeiro' | 'segundo';

/** Qual dos dois usuários de desenvolvimento o cookie do navegador escolhe. */
export function readDevUser(cookieHeader: string): DevUserChoice {
  const chosen = cookieHeader
    .split(';')
    .map((part) => part.trim().split('='))
    .find(([name]) => name === DEV_USER_COOKIE);
  return chosen?.[1] === DEV_SECOND_USER ? 'segundo' : 'primeiro';
}

/** O texto que grava (ou apaga) a escolha em `document.cookie`. */
export function writeDevUser(choice: DevUserChoice): string {
  return choice === 'segundo'
    ? `${DEV_USER_COOKIE}=${DEV_SECOND_USER}; path=/; samesite=lax`
    : `${DEV_USER_COOKIE}=; path=/; max-age=0; samesite=lax`;
}

/**
 * Grava a escolha neste navegador e recarrega: a casca (o nome na barra lateral) e toda a tela
 * vêm do servidor, que lê o mesmo cookie.
 */
export function applyDevUser(choice: DevUserChoice): void {
  document.cookie = writeDevUser(choice);
  window.location.reload();
}
