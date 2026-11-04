'use client';

import Link from 'next/link';
import { useState } from 'react';

import { forgotPasswordSchema, newPasswordSchema, resetCodeSchema } from '../schemas/auth.schemas';
import { resetPassword, sendForgotPasswordEmail } from '../services/auth.service';

type Step = 'request' | 'code' | 'password' | 'done';
type FieldKey = 'email' | 'code' | 'newPassword' | 'confirmPassword';

export function ForgotPasswordForm() {
  const [step, setStep] = useState<Step>('request');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [serverError, setServerError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  function goTo(next: Step) {
    setErrors({});
    setServerError('');
    setStep(next);
  }

  async function handleRequest(e: React.FormEvent) {
    e.preventDefault();
    setServerError('');
    setErrors({});

    const result = forgotPasswordSchema.safeParse({ email });
    if (!result.success) {
      setErrors({ email: result.error.issues[0]?.message ?? 'E-mail inválido' });
      return;
    }

    setIsLoading(true);
    try {
      await sendForgotPasswordEmail({ email: result.data.email });
      setStep('code');
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Erro inesperado. Tente novamente.');
    } finally {
      setIsLoading(false);
    }
  }

  function handleCodeContinue(e: React.FormEvent) {
    e.preventDefault();
    setServerError('');
    setErrors({});

    const result = resetCodeSchema.safeParse({ code });
    if (!result.success) {
      setErrors({ code: result.error.issues[0]?.message ?? 'Código obrigatório' });
      return;
    }
    setStep('password');
  }

  async function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    setServerError('');
    setErrors({});

    const result = newPasswordSchema.safeParse({ newPassword, confirmPassword });
    if (!result.success) {
      const fieldErrors: Partial<Record<FieldKey, string>> = {};
      for (const issue of result.error.issues) {
        fieldErrors[issue.path[0] as FieldKey] = issue.message;
      }
      setErrors(fieldErrors);
      return;
    }

    setIsLoading(true);
    try {
      await resetPassword({ email, code, newPassword });
      setStep('done');
    } catch (err) {
      setServerError(
        err instanceof Error ? err.message : 'Erro inesperado. Verifique o código e tente de novo.'
      );
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="w-full">
      <Link
        href="/login"
        className="mb-6 inline-flex items-center gap-2 text-sm text-ink-mute transition-colors hover:text-ink-secondary"
      >
        <ArrowLeftIcon />
        Voltar para o login
      </Link>

      {step === 'done' && (
        <div className="text-center">
          <div className="mx-auto mb-6 flex h-14 w-14 items-center justify-center rounded-full border border-success/40 bg-success-subdued">
            <CheckIcon />
          </div>
          <h2 className="mb-3 text-xl font-semibold text-ink">Senha redefinida!</h2>
          <p className="mb-6 text-sm text-ink-mute">
            Sua senha foi alterada com sucesso. Use a nova senha para entrar.
          </p>
          <Link
            href="/login"
            className="inline-block w-full rounded-full bg-primary px-6 py-3 text-center font-semibold text-on-primary shadow-sm transition-all hover:bg-primary-press"
          >
            Ir para o login
          </Link>
        </div>
      )}

      {step === 'request' && (
        <>
          <Header
            title="Recuperar senha"
            subtitle="Digite seu e-mail e enviaremos um código para redefinir sua senha."
          />
          <form onSubmit={handleRequest} noValidate className="space-y-5">
            <Field
              id="email"
              label="E-mail"
              type="email"
              value={email}
              placeholder="seu@email.com"
              autoComplete="email"
              error={errors.email}
              onChange={setEmail}
            />
            {serverError && <ServerError message={serverError} />}
            <SubmitButton loading={isLoading} idle="Enviar código" busy="Enviando..." />
            <button
              type="button"
              onClick={() => goTo('code')}
              className="w-full text-sm text-ink-mute transition-colors hover:text-ink-secondary"
            >
              Já tenho um código
            </button>
          </form>
        </>
      )}

      {step === 'code' && (
        <>
          <Header
            title="Digite o código"
            subtitle={`Enviamos um código para ${email || 'seu e-mail'}. Informe-o abaixo para continuar.`}
          />
          <form onSubmit={handleCodeContinue} noValidate className="space-y-5">
            <Field
              id="code"
              label="Código"
              value={code}
              placeholder="Código recebido por e-mail"
              error={errors.code}
              onChange={setCode}
            />
            {serverError && <ServerError message={serverError} />}
            <SubmitButton loading={false} idle="Continuar" busy="Continuar" />
            <button
              type="button"
              onClick={() => goTo('request')}
              className="w-full text-sm text-ink-mute transition-colors hover:text-ink-secondary"
            >
              Voltar
            </button>
          </form>
        </>
      )}

      {step === 'password' && (
        <>
          <Header title="Nova senha" subtitle="Defina sua nova senha e confirme-a para concluir." />
          <form onSubmit={handlePasswordSubmit} noValidate className="space-y-5">
            <Field
              id="newPassword"
              label="Nova senha"
              type="password"
              value={newPassword}
              placeholder="Digite a nova senha"
              autoComplete="new-password"
              error={errors.newPassword}
              onChange={setNewPassword}
            />
            <Field
              id="confirmPassword"
              label="Confirmar nova senha"
              type="password"
              value={confirmPassword}
              placeholder="Digite a senha novamente"
              autoComplete="new-password"
              error={errors.confirmPassword}
              onChange={setConfirmPassword}
            />
            {serverError && <ServerError message={serverError} />}
            <SubmitButton loading={isLoading} idle="Redefinir senha" busy="Redefinindo..." />
            <button
              type="button"
              onClick={() => goTo('code')}
              className="w-full text-sm text-ink-mute transition-colors hover:text-ink-secondary"
            >
              Voltar
            </button>
          </form>
        </>
      )}
    </div>
  );
}

function Header({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="mb-8">
      <h1 className="text-2xl font-semibold tracking-tight text-ink">{title}</h1>
      <p className="mt-1 text-sm text-ink-mute">{subtitle}</p>
    </div>
  );
}

function SubmitButton({ loading, idle, busy }: { loading: boolean; idle: string; busy: string }) {
  return (
    <button
      type="submit"
      disabled={loading}
      className="w-full rounded-full bg-primary px-6 py-3 font-semibold text-on-primary shadow-sm transition-all hover:bg-primary-press disabled:cursor-not-allowed disabled:opacity-60"
    >
      {loading ? busy : idle}
    </button>
  );
}

interface FieldProps {
  id: string;
  label: string;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
  type?: string;
  autoComplete?: string;
  error?: string;
}

function Field({
  id,
  label,
  value,
  placeholder,
  onChange,
  type = 'text',
  autoComplete,
  error,
}: FieldProps) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-ink-secondary">
        {label}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        className={`w-full rounded-lg border bg-canvas px-4 py-3 text-sm text-ink placeholder:text-ink-mute outline-none transition-all ${
          error
            ? 'border-destructive focus:ring-2 focus:ring-destructive-subdued'
            : 'border-hairline-input focus:border-primary focus:ring-2 focus:ring-primary/15'
        }`}
      />
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

function ServerError({ message }: { message: string }) {
  return (
    <div className="rounded-lg border border-destructive/40 bg-destructive-subdued px-4 py-3">
      <p className="text-sm text-destructive">{message}</p>
    </div>
  );
}

function ArrowLeftIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m12 19-7-7 7-7" />
      <path d="M19 12H5" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="#16a34a"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}
