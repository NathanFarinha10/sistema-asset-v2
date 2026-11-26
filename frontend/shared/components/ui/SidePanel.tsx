'use client';

import { X } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';

import { cn } from '@/shared/utils/cn';

export interface SidePanelProps {
  title: string;
  /** Etiquetas ou uma linha de contexto sob o título (situação, prazo). */
  subtitle?: ReactNode;
  open: boolean;
  onClose: () => void;
  /** Passos do fluxo guiado, mostrados no topo. */
  steps?: string[];
  currentStep?: number;
  children: ReactNode;
  footer?: ReactNode;
}

/**
 * Casca dos fluxos guiados: abre sobre a página, sem trocar de tela, com os passos no topo
 * (arquitetura de páginas › Fluxos guiados).
 */
export function SidePanel({
  title,
  subtitle,
  open,
  onClose,
  steps,
  currentStep = 0,
  children,
  footer,
}: SidePanelProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <button
        type="button"
        aria-label="Fechar painel"
        className="absolute inset-0 cursor-default bg-shadow-navy/30"
        onClick={onClose}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative flex h-full w-full max-w-xl flex-col border-l border-hairline bg-canvas shadow-level-3"
      >
        <header className="border-b border-hairline px-6 pt-5 pb-4">
          <div className="flex items-start justify-between gap-4">
            <h2 className="text-heading-lg text-ink-heading">{title}</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar painel"
              className="cursor-pointer rounded-md p-1 text-ink-mute transition-colors hover:bg-canvas-soft hover:text-ink"
            >
              <X size={18} />
            </button>
          </div>
          {subtitle ? (
            <div className="mt-2 flex flex-wrap items-center gap-2">{subtitle}</div>
          ) : null}
          {steps && steps.length > 0 ? (
            <ol className="mt-4 flex flex-wrap gap-x-4 gap-y-2" aria-label="Passos">
              {steps.map((step, index) => (
                <li
                  key={step}
                  aria-current={index === currentStep ? 'step' : undefined}
                  className={cn(
                    'flex items-center gap-2 text-caption',
                    index === currentStep ? 'text-ink-heading' : 'text-ink-mute'
                  )}
                >
                  <span
                    className={cn(
                      'tnum flex size-5 items-center justify-center rounded-full border text-caption',
                      index === currentStep
                        ? 'border-gold bg-gold-subdued text-gold-ink'
                        : 'border-hairline-input'
                    )}
                  >
                    {index + 1}
                  </span>
                  {step}
                </li>
              ))}
            </ol>
          ) : null}
        </header>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer ? (
          <footer className="flex justify-end gap-2 border-t border-hairline px-6 py-3">
            {footer}
          </footer>
        ) : null}
      </aside>
    </div>
  );
}
