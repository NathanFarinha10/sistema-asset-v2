import type { CookieOptions } from 'express';

export const AUTH_COOKIE_NAME = 'token';

/**
 * Só no modo sem login (`AUTH_DISABLED=true`, proibido em produção): o cookie que diz qual dos
 * dois usuários fixos de desenvolvimento responde. Com o valor `segundo`, é o segundo.
 */
export const DEV_USER_COOKIE = 'hp_dev_user';
export const DEV_SECOND_USER = 'segundo';

/**
 * Cookie httpOnly usado para transportar o JWT de autenticação. O token nunca
 * é exposto para JavaScript do cliente: é definido aqui no login e lido de
 * volta pelo middleware `authenticate`.
 *
 * `sameSite: 'none'` + `secure: true` é obrigatório quando o front-end roda em
 * uma origem diferente da API (ex.: `app.empresa.com` chamando
 * `api.empresa.com`). Sem isso o navegador não envia o cookie em requisições
 * cross-site iniciadas por `fetch`/`xhr`. Como `SameSite=None` desliga a
 * proteção CSRF nativa do navegador, a borda da API conta com o middleware
 * `csrfOriginGuard` para barrar requisições mutadoras de origens não
 * autorizadas.
 */
const baseAuthCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: 'none',
  path: '/',
};

export const buildAuthCookieOptions = (expiresAt: Date): CookieOptions => ({
  ...baseAuthCookieOptions,
  expires: expiresAt,
});

/**
 * Atributos usados para invalidar o cookie de autenticação no logout. Devem
 * espelhar `buildAuthCookieOptions` (exceto a expiração) para que o navegador
 * remova exatamente o mesmo cookie definido no login.
 */
export const buildClearAuthCookieOptions = (): CookieOptions => ({
  ...baseAuthCookieOptions,
});
