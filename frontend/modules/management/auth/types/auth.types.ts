export type Role = 'Administrador' | 'Gestão' | 'Mesa' | 'Risco e compliance' | 'Backoffice';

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
