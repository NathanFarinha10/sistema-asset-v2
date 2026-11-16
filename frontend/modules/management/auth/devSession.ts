import type { Role } from './types/auth.types';

/**
 * Modo de desenvolvimento sem autenticação (herdado do HighSDK).
 *
 * Com `NEXT_PUBLIC_DISABLE_AUTH=true` o hub deixa de exigir sessão: as telas
 * abrem direto com a identidade de desenvolvimento abaixo. Precisa estar ligado
 * junto com `AUTH_DISABLED=true` no backend — senão a tela abre e a API responde
 * 401 em toda chamada.
 *
 * É uma variável `NEXT_PUBLIC_`, ou seja, vai para o bundle do cliente: serve
 * para desenvolvimento local, nunca para um ambiente publicado.
 */
export const AUTH_DISABLED = process.env.NEXT_PUBLIC_DISABLE_AUTH === 'true';

export interface DevSession {
  id: string;
  email: string;
  name: string;
  roles: Role[];
}

export const DEV_SESSION: DevSession = {
  id: process.env.NEXT_PUBLIC_DEV_USER_ID ?? '00000000-0000-0000-0000-000000000001',
  email: process.env.NEXT_PUBLIC_DEV_USER_EMAIL ?? 'dev@highpar.local',
  name: 'Desenvolvimento',
  roles: ['Administrador', 'Desenvolvimento'],
};

/**
 * O segundo usuário fixo de desenvolvimento: existe para testar o segundo olho (quem pede não
 * aprova) num ambiente que só tem uma pessoa. O id é o mesmo do backend (`env.devSecondUserId`).
 */
export const DEV_SECOND_SESSION: DevSession = {
  id: 'a1b2c3d4-0000-4000-8000-000000000002',
  email: 'dev2@highpar.local',
  name: 'Desenvolvimento 2 (segundo olho)',
  roles: ['Administrador', 'Desenvolvimento'],
};

/** O cookie que diz qual dos dois responde; o backend lê o mesmo (`DEV_USER_COOKIE`). */
export const DEV_USER_COOKIE = 'hp_dev_user';
export const DEV_SECOND_USER = 'segundo';

/** A identidade de desenvolvimento para o valor do cookie. */
export function devSessionFor(cookieValue: string | null | undefined): DevSession {
  return cookieValue === DEV_SECOND_USER ? DEV_SECOND_SESSION : DEV_SESSION;
}
