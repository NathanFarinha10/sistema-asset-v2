'use client';

import { useId, useState } from 'react';
import { createPortal } from 'react-dom';

import { cn } from '@/shared/utils/cn';

/**
 * Ícone "!" que mostra uma explicação curta ao passar o mouse ou ao receber o foco do teclado.
 * Serve para o aviso que não precisa ocupar lugar na tela (a razão de um traço, a origem de um
 * número). O balão é `fixed` e vai para o `body` (portal), então a tabela com rolagem e a coluna
 * travada não o cortam nem o cobrem.
 */
export interface InfoHintProps {
  /** O que o balão diz; também é o nome acessível do ícone. */
  text: string;
  /** `overdue` (terracota) para o que merece atenção; `mute` para o que é só informação. */
  tone?: 'mute' | 'overdue';
  className?: string;
}

const BUBBLE_WIDTH = 288;
const MARGIN = 8;

export function InfoHint({ text, tone = 'overdue', className }: InfoHintProps) {
  const id = useId();
  const [anchor, setAnchor] = useState<{ x: number; y: number } | null>(null);

  const open = (element: HTMLElement) => {
    const box = element.getBoundingClientRect();
    const x = Math.min(
      Math.max(MARGIN, box.left + box.width / 2 - BUBBLE_WIDTH / 2),
      window.innerWidth - BUBBLE_WIDTH - MARGIN
    );
    setAnchor({ x, y: box.bottom + 6 });
  };

  return (
    <>
      <button
        type="button"
        aria-label={text}
        aria-describedby={anchor ? id : undefined}
        onMouseEnter={(event) => open(event.currentTarget)}
        onMouseLeave={() => setAnchor(null)}
        onFocus={(event) => open(event.currentTarget)}
        onBlur={() => setAnchor(null)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setAnchor(null);
        }}
        className={cn(
          'inline-flex h-4 w-4 shrink-0 cursor-help items-center justify-center rounded-full border text-[10px] leading-none font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
          tone === 'overdue'
            ? 'border-overdue bg-overdue-subdued text-overdue'
            : 'border-hairline-input text-ink-mute',
          className
        )}
      >
        !
      </button>
      {anchor
        ? createPortal(
            <span
              id={id}
              role="tooltip"
              style={{ left: anchor.x, top: anchor.y, width: BUBBLE_WIDTH }}
              className="pointer-events-none fixed z-50 rounded-md bg-brand-dark px-3 py-2 text-caption whitespace-normal text-on-primary shadow-lg"
            >
              {text}
            </span>,
            document.body
          )
        : null}
    </>
  );
}
