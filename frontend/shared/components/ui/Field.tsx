import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';

import { cn } from '@/shared/utils/cn';

export interface FieldProps {
  label: ReactNode;
  hint?: string;
  error?: string;
  children: ReactNode;
  className?: string;
}

/** Rótulo, controle, ajuda e erro. O `<label>` envolve o controle, o que já os associa. */
export function Field({ label, hint, error, children, className }: FieldProps) {
  return (
    <label className={cn('flex flex-col gap-1.5', className)}>
      <span className="text-body-md font-medium text-ink-secondary">{label}</span>
      {children}
      {hint && !error ? <span className="text-caption text-ink-mute">{hint}</span> : null}
      {error ? (
        <span role="alert" className="text-caption text-destructive">
          {error}
        </span>
      ) : null}
    </label>
  );
}

const CONTROL_CLASSES = cn(
  'min-h-9 w-full rounded-sm border border-hairline-input bg-canvas px-3 py-2 text-body-md text-ink',
  'placeholder:text-ink-mute focus:border-primary focus:ring-2 focus:ring-primary/25 focus:outline-none',
  'disabled:cursor-not-allowed disabled:bg-canvas-soft disabled:text-ink-mute',
  'aria-invalid:border-destructive'
);

export function TextInput({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(CONTROL_CLASSES, className)} {...props} />;
}

export function Select({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cn(CONTROL_CLASSES, 'cursor-pointer', className)} {...props} />;
}

export function TextArea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(CONTROL_CLASSES, 'min-h-20 resize-y', className)} {...props} />;
}

/** Data com `tnum`: datas são números e se alinham como números. */
export function DateInput({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input type="date" className={cn(CONTROL_CLASSES, 'tnum', className)} {...props} />;
}
