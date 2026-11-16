export { LoginForm } from './components/LoginForm';
export { ForgotPasswordForm } from './components/ForgotPasswordForm';
export { RoleSelection } from './components/RoleSelection';
export { RoleSwitcher } from './components/RoleSwitcher';
export { SessionGuard } from './components/SessionGuard';
export { LogoutButton } from './components/LogoutButton';
export { ROLE_LABELS, ROLE_ORDER, permissionNamesToRoles } from './roles';
export { canAccessDevPanel, canAccessSection } from './access';
export { CAPABILITIES, canDo } from './capabilities';
export type { Capability } from './capabilities';
export {
  AUTH_DISABLED,
  DEV_SECOND_SESSION,
  DEV_SECOND_USER,
  DEV_SESSION,
  DEV_USER_COOKIE,
  devSessionFor,
} from './devSession';
export type { DevSession } from './devSession';
export { clearSession, setActiveRole, saveSession, getRememberedEmail } from './utils/session';
export { login, logout, sendForgotPasswordEmail, resetPassword } from './services/auth.service';
export { sessionSchema, roleSchema } from './schemas/auth.schemas';
export type { LoginFormData, ForgotPasswordFormData } from './schemas/auth.schemas';
export type { Role, SessionUser } from './types/auth.types';
