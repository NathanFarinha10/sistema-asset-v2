'use client';

import { SquareTerminal, UserRound } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

import { cn } from '@/shared/utils/cn';
import { initialsOf } from '@/shared/utils/initials';

export interface UserMenuProps {
  name: string;
  roleLabel: string;
  accountHref: string;
  /** Só para quem pode: o Painel de Desenvolvimento aparece no menu e some para os demais. */
  devPanel?: { href: string; label: string; active: boolean };
  /** O botão de sair (precisa da sessão, que o componente não conhece). */
  logout?: ReactNode;
  className?: string;
}

const ITEM_CLASSES =
  'flex h-9 w-full items-center gap-2 rounded-md px-3 text-left text-body-md text-ink hover:bg-canvas-soft';

/**
 * O usuário como um círculo no canto superior direito (pedido de 26/11/2026): as iniciais abrem um
 * menu com o nome, o papel, a conta, o Painel de Desenvolvimento (quando o papel permite) e o sair.
 * Fecha no Esc, no clique fora e ao escolher um item.
 */
export function UserMenu({
  name,
  roleLabel,
  accountHref,
  devPanel,
  logout,
  className,
}: UserMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onPointer);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onPointer);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={cn('relative', className)}>
      <button
        type="button"
        aria-label={`Menu do usuário: ${name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          'flex size-8 cursor-pointer items-center justify-center rounded-full bg-sidebar text-caption font-semibold text-sidebar-ink transition-shadow',
          'hover:ring-2 hover:ring-gold/60 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none',
          open && 'ring-2 ring-gold'
        )}
      >
        <span aria-hidden="true">{initialsOf(name)}</span>
      </button>

      {open ? (
        <div
          id={menuId}
          role="menu"
          aria-label="Usuário"
          className="absolute top-full right-0 z-40 mt-2 w-64 rounded-lg border border-hairline bg-canvas p-2 shadow-level-3"
        >
          <div className="flex flex-col px-3 py-2">
            <span className="truncate text-body-md font-medium text-ink-heading">{name}</span>
            <span className="truncate text-caption text-ink-mute">{roleLabel}</span>
          </div>
          <div className="my-1 border-t border-hairline" />
          <Link
            role="menuitem"
            href={accountHref}
            onClick={() => setOpen(false)}
            className={ITEM_CLASSES}
          >
            <UserRound size={16} aria-hidden="true" />
            Minha conta
          </Link>
          {devPanel ? (
            <Link
              role="menuitem"
              href={devPanel.href}
              aria-current={devPanel.active ? 'page' : undefined}
              onClick={() => setOpen(false)}
              className={ITEM_CLASSES}
            >
              <SquareTerminal size={16} aria-hidden="true" />
              {devPanel.label}
            </Link>
          ) : null}
          {logout ? <div className="mt-1 border-t border-hairline pt-1">{logout}</div> : null}
        </div>
      ) : null}
    </div>
  );
}
