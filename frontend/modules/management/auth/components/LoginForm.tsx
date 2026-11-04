'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { loginSchema, type LoginFormData } from '../schemas/auth.schemas';
import { login } from '../services/auth.service';
import { getRememberedEmail, saveSession, setActiveRole } from '../utils/session';

export function LoginForm() {
  const router = useRouter();
  const [formData, setFormData] = useState<LoginFormData>(() => ({
    email: getRememberedEmail(),
    password: '',
  }));
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<keyof LoginFormData, string>>>({});
  const [serverError, setServerError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  function handleChange(field: keyof LoginFormData, value: string | boolean) {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setServerError('');

    const result = loginSchema.safeParse(formData);
    if (!result.success) {
      const fieldErrors: Partial<Record<keyof LoginFormData, string>> = {};
      for (const issue of result.error.issues) {
        const field = issue.path[0] as keyof LoginFormData;
        fieldErrors[field] = issue.message;
      }
      setErrors(fieldErrors);
      return;
    }

    setIsLoading(true);
    try {
      const session = await login({
        email: result.data.email,
        password: result.data.password,
      });

      if (session.roles.length === 0) {
        setServerError(
          'Sua conta ainda não tem permissões. Procure um administrador para liberar o acesso.'
        );
        setIsLoading(false);
        return;
      }

      // Sem o checkbox, mantemos a sessão sempre persistida (auto-login) e o e-mail lembrado.
      saveSession(session, true);

      if (session.roles.length > 1) {
        router.push('/selecionar-perfil');
        return;
      }

      setActiveRole(session.roles[0]);
      router.push('/inicio');
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Erro inesperado. Tente novamente.');
      setIsLoading(false);
    }
  }

  return (
    <div className="w-full">
      <h1 className="text-2xl font-semibold tracking-tight text-ink">Acesse a plataforma</h1>
      <p className="mb-8 mt-1 text-sm text-ink-mute">Entre com seu e-mail corporativo</p>

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <div className="space-y-1.5">
          <label htmlFor="email" className="block text-sm font-medium text-ink-secondary">
            E-mail
          </label>
          <input
            id="email"
            type="email"
            value={formData.email}
            onChange={(e) => handleChange('email', e.target.value)}
            placeholder="seu@email.com"
            autoComplete="email"
            className={`w-full rounded-lg border bg-canvas px-4 py-3 text-sm text-ink placeholder:text-ink-mute outline-none transition-all ${
              errors.email
                ? 'border-destructive focus:ring-2 focus:ring-destructive-subdued'
                : 'border-hairline-input focus:border-primary focus:ring-2 focus:ring-primary/15'
            }`}
          />
          {errors.email && <p className="text-xs text-destructive">{errors.email}</p>}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="password" className="block text-sm font-medium text-ink-secondary">
            Senha
          </label>
          <div className="relative">
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              value={formData.password}
              onChange={(e) => handleChange('password', e.target.value)}
              placeholder="Digite sua senha"
              autoComplete="current-password"
              className={`w-full rounded-lg border bg-canvas px-4 py-3 pr-12 text-sm text-ink placeholder:text-ink-mute outline-none transition-all ${
                errors.password
                  ? 'border-destructive focus:ring-2 focus:ring-destructive-subdued'
                  : 'border-hairline-input focus:border-primary focus:ring-2 focus:ring-primary/15'
              }`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-ink-mute transition-colors hover:text-ink-secondary"
            >
              {showPassword ? <EyeOffIcon /> : <EyeIcon />}
            </button>
          </div>
          {errors.password && <p className="text-xs text-destructive">{errors.password}</p>}
        </div>

        <div className="flex items-center justify-end pt-1">
          <Link
            href="/forgot-password"
            className="text-sm font-medium text-primary transition-colors hover:text-primary-press"
          >
            Esqueci minha senha
          </Link>
        </div>

        {serverError && (
          <div className="rounded-lg border border-destructive/40 bg-destructive-subdued px-4 py-3">
            <p className="text-sm text-destructive">{serverError}</p>
          </div>
        )}

        <button
          type="submit"
          disabled={isLoading}
          className="mt-2 w-full rounded-full bg-primary px-6 py-3 font-semibold text-on-primary shadow-sm transition-all hover:bg-primary-press disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isLoading ? 'Entrando...' : 'Entrar'}
        </button>
      </form>
    </div>
  );
}

function EyeIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function EyeOffIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
      <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
      <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
      <line x1="2" x2="22" y1="2" y2="22" />
    </svg>
  );
}
