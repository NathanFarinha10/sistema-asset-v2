import { AlertTriangle, Inbox, Lock, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from '@/shared/utils/cn';

/**
 * Os estados de toda página (arquitetura de páginas › Estados). Nunca uma tela branca com
 * "Carregando…", nunca um erro genérico.
 */

interface StateFrameProps {
  icon: ReactNode;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  role?: 'alert' | 'status';
  className?: string;
}

function StateFrame({ icon, title, children, action, role, className }: StateFrameProps) {
  return (
    <div
      role={role}
      className={cn(
        'flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-hairline-input bg-canvas px-6 py-12 text-center',
        className
      )}
    >
      <span className="text-ink-mute">{icon}</span>
      <p className="text-heading-md text-ink-heading">{title}</p>
      {children ? <div className="max-w-md text-body-md text-ink-mute">{children}</div> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

export interface EmptyStateProps {
  title: string;
  /** O que vai aparecer ali e como fazer aparecer. */
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ title, children, action, className }: EmptyStateProps) {
  return (
    <StateFrame icon={<Inbox size={28} />} title={title} action={action} className={className}>
      {children}
    </StateFrame>
  );
}

export interface ErrorStateProps {
  title?: string;
  /** O que deu errado e o que fazer. */
  children?: ReactNode;
  /** Código do erro para o suporte. */
  code?: string;
  action?: ReactNode;
}

export function ErrorState({
  title = 'Não foi possível carregar esta página',
  children,
  code,
  action,
}: ErrorStateProps) {
  return (
    <StateFrame
      role="alert"
      icon={<AlertTriangle size={28} className="text-destructive" />}
      title={title}
      action={action}
    >
      {children}
      {code ? <p className="tnum mt-2 text-caption">Código para o suporte: {code}</p> : null}
    </StateFrame>
  );
}

export interface NoPermissionProps {
  /** O que falta. */
  missing: string;
  /** Quem concede. */
  grantedBy: string;
  title?: string;
}

export function NoPermission({
  missing,
  grantedBy,
  title = 'Você ainda não tem acesso a isto',
}: NoPermissionProps) {
  return (
    <StateFrame role="status" icon={<Lock size={28} />} title={title}>
      Falta: {missing}. Quem concede: {grantedBy}.
    </StateFrame>
  );
}

export interface PartialDataBannerProps {
  children: ReactNode;
  className?: string;
}

/** Faixa creme: a tela abre com o que há e diz o que falta. */
export function PartialDataBanner({ children, className }: PartialDataBannerProps) {
  return (
    <div
      role="status"
      className={cn(
        'flex items-start gap-3 rounded-md bg-canvas-cream px-4 py-3 text-body-md text-ink',
        className
      )}
    >
      <TriangleAlert size={16} className="mt-0.5 shrink-0 text-gold-ink" />
      <div>{children}</div>
    </div>
  );
}

export interface LoadingSkeletonProps {
  /** `page` desenha cabeçalho, números e tabela; `table` só a tabela. */
  variant?: 'page' | 'table' | 'figures';
  rows?: number;
}

function Bone({ className }: { className?: string }) {
  return <div className={cn('animate-skeleton rounded-md bg-hairline', className)} />;
}

/** Esqueleto com o desenho da página. */
export function LoadingSkeleton({ variant = 'page', rows = 6 }: LoadingSkeletonProps) {
  const table = (
    <div className="flex flex-col gap-2 rounded-lg border border-hairline bg-canvas p-4">
      <Bone className="h-4 w-full" />
      {Array.from({ length: rows }, (_, index) => (
        <Bone key={index} className="h-6 w-full" />
      ))}
    </div>
  );
  const figures = (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
      {Array.from({ length: 4 }, (_, index) => (
        <div
          key={index}
          className="flex flex-col gap-3 rounded-lg border border-hairline bg-canvas p-5"
        >
          <Bone className="h-3 w-20" />
          <Bone className="h-7 w-28" />
        </div>
      ))}
    </div>
  );

  return (
    <div role="status" aria-label="Carregando" className="flex flex-col gap-6">
      {variant === 'page' ? (
        <div className="flex flex-col gap-2">
          <Bone className="h-7 w-64" />
          <Bone className="h-4 w-96 max-w-full" />
        </div>
      ) : null}
      {variant !== 'table' ? figures : null}
      {variant !== 'figures' ? table : null}
    </div>
  );
}
