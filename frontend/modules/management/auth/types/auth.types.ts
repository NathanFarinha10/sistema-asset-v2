/**
 * Os papéis do sistema (ADR 0012), na ordem em que a tela os mostra. Espelho de
 * `backend/src/shared/domain/roles.ts`.
 */
export const ROLE_NAMES = [
  'Administrador',
  'Diretor de gestão',
  'Gestor de portfólio',
  'Analista de investimentos',
  'Trader',
  'Diretor de risco e compliance',
  'Analista de risco e compliance',
  'Operações',
  'Controller',
  'Comercial e RI',
  'Desenvolvimento',
] as const;
export type Role = (typeof ROLE_NAMES)[number];

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  roles: Role[];
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface ForgotPasswordRequest {
  email: string;
}

export interface ResetPasswordRequest {
  email: string;
  code: string;
  newPassword: string;
}
