import type { ButtonHTMLAttributes, ReactNode } from 'react';

import { cn } from '@/shared/utils/cn';

/**
 * `primary` é o único botão preenchido e aparece uma vez por tela (DESIGN.md › Botões).
 * `destructive` só existe dentro de uma confirmação, nunca na barra de ações.
 */
export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'destructive';
export type ButtonSize = 'sm' | 'md';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
  children?: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-on-primary hover:bg-primary-hover active:bg-primary-press',
  secondary: 'border border-primary bg-canvas text-primary hover:bg-primary-subdued',
  ghost: 'bg-transparent text-ink-secondary hover:bg-primary-subdued/60 hover:text-ink',
  destructive: 'bg-destructive text-on-primary hover:opacity-90',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-button-sm',
  md: 'h-9 px-4 text-button-md',
};

/** As classes do botão, para o link que tem a mesma cara (`ButtonLink`). */
export function buttonClasses({
  variant = 'secondary',
  size = 'md',
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
}): string {
  return cn(
    'inline-flex cursor-pointer items-center justify-center gap-2 rounded-full whitespace-nowrap transition-colors',
    'disabled:cursor-not-allowed disabled:opacity-50',
    variant === 'ghost' && size === 'md' && 'px-3',
    VARIANT_CLASSES[variant],
    SIZE_CLASSES[size],
    className
  );
}

export function Button({
  variant = 'secondary',
  size = 'md',
  icon,
  children,
  className,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button type={type} className={buttonClasses({ variant, size, className })} {...props}>
      {icon}
      {children}
    </button>
  );
}
