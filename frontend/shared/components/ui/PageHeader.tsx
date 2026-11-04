import type { ReactNode } from 'react';

import { cn } from '@/shared/utils/cn';

export interface PageHeaderProps {
  title: string;
  /** A pergunta que a página responde. */
  question?: string;
  /** Selos ao lado do título (rascunho, exemplo, data fora de hoje). */
  badges?: ReactNode;
  /** No máximo uma ação primária; as demais em `secondary` ou `ghost`. */
  actions?: ReactNode;
  className?: string;
}

/** Cabeçalho de toda tela de lista ou painel. */
export function PageHeader({ title, question, badges, actions, className }: PageHeaderProps) {
  return (
    <header className={cn('flex flex-wrap items-start justify-between gap-4', className)}>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-display-md text-ink-heading">{title}</h1>
          {badges}
        </div>
        {question ? <p className="mt-2 text-body-lg text-ink-mute">{question}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}
