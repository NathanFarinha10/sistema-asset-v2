import { CircleAlert, CircleCheck, Clock3, FileX, Info } from 'lucide-react';

import { cn } from '@/shared/utils/cn';

const statuses = {
  valid: { label: 'Validada', icon: CircleCheck, color: 'text-success' },
  warning: { label: 'Com avisos', icon: Info, color: 'text-ink-secondary' },
  attention: { label: 'Precisa de revisão', icon: CircleAlert, color: 'text-overdue' },
  refused: { label: 'Arquivo recusado', icon: FileX, color: 'text-overdue' },
  failed: { label: 'Falha na leitura', icon: FileX, color: 'text-destructive' },
  waiting: { label: 'Aguardando leitura', icon: Clock3, color: 'text-ink-secondary' },
} as const;

export type ValidationState = keyof typeof statuses;

export function ValidationStatus({ state }: { state: ValidationState }) {
  const { label, icon: Icon, color } = statuses[state];
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-caption font-semibold', color)}>
      <Icon size={15} aria-hidden="true" />
      {label}
    </span>
  );
}
