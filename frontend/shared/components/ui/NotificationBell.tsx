'use client';

import { Bell } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { cn } from '@/shared/utils/cn';

export type NotificationSeverity = 'alta' | 'media' | 'baixa';

export interface NotificationItem {
  id: string;
  /** A categoria em palavras (Tarefa, Evento, Aprovação). */
  kind: string;
  title: string;
  detail: string;
  href: string;
  severity: NotificationSeverity;
  read: boolean;
  /** Ações sobre o aviso, ao lado do texto (Adiar, Dispensar…); quem usa o sino as executa. */
  actions?: { id: string; label: string }[];
}

export interface NotificationBellProps {
  items: NotificationItem[];
  /** Quantos ainda não foram lidos: o número do sino. */
  unreadCount: number;
  loading?: boolean;
  /** A mensagem de erro de carga, quando houver. */
  error?: string | null;
  /** Abriu ou fechou o painel (a tela aproveita para recarregar). */
  onOpenChange?: (open: boolean) => void;
  /** Escolheu um alerta: a tela marca como lido e navega. */
  onOpenItem: (item: NotificationItem) => void;
  /** Escolheu uma das ações do aviso. */
  onItemAction?: (item: NotificationItem, actionId: string) => void;
  onMarkAllRead: () => void;
  /** Esconde da lista os alertas já lidos, para ela não ficar longa. */
  onClearRead: () => void;
  className?: string;
}

const DOT_CLASSES: Record<NotificationSeverity, string> = {
  alta: 'bg-overdue',
  media: 'bg-gold',
  baixa: 'bg-hairline-input',
};

const SEVERITY_TEXT: Record<NotificationSeverity, string> = {
  alta: 'Urgente',
  media: 'Importante',
  baixa: 'Informativo',
};

/**
 * O sino do cabeçalho (27/11/2026): abre a lista dos alertas de quem está logado, com o número dos
 * que ainda não foram lidos. Só apresenta: de onde vêm os alertas e o que é "lido" é da tela que o
 * usa. Fecha no Esc, no clique fora e ao escolher um alerta.
 */
export function NotificationBell({
  items,
  unreadCount,
  loading = false,
  error = null,
  onOpenChange,
  onOpenItem,
  onItemAction,
  onMarkAllRead,
  onClearRead,
  className,
}: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  const change = (next: boolean) => {
    setOpen(next);
    onOpenChange?.(next);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        onOpenChange?.(false);
      }
    };
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
        onOpenChange?.(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onPointer);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onPointer);
    };
  }, [open, onOpenChange]);

  const label =
    unreadCount > 0
      ? `Notificações: ${unreadCount} ${unreadCount === 1 ? 'não lida' : 'não lidas'}`
      : 'Notificações';

  return (
    <div ref={rootRef} className={cn('relative', className)}>
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => change(!open)}
        className={cn(
          'relative flex size-8 cursor-pointer items-center justify-center rounded-full text-ink-secondary transition-colors',
          'hover:bg-canvas-soft focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none',
          open && 'bg-canvas-soft'
        )}
      >
        <Bell size={18} aria-hidden="true" />
        {unreadCount > 0 ? (
          <span
            aria-hidden="true"
            className="tnum absolute -top-0.5 -right-0.5 flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] leading-4 font-semibold text-white"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          id={panelId}
          role="region"
          aria-label="Notificações"
          className="absolute top-full right-0 z-40 mt-2 flex max-h-[70vh] w-[min(24rem,calc(100vw-2rem))] flex-col rounded-lg border border-hairline bg-canvas shadow-level-3"
        >
          <div className="flex flex-col gap-1 border-b border-hairline px-4 py-2">
            <span className="text-body-md font-medium text-ink-heading">Notificações</span>
            <div className="-ml-3 flex flex-wrap items-center">
              <Button
                size="sm"
                variant="ghost"
                disabled={unreadCount === 0}
                onClick={onMarkAllRead}
              >
                Marcar todas como lidas
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={!items.some((item) => item.read)}
                onClick={onClearRead}
              >
                Limpar lidas
              </Button>
            </div>
          </div>

          <div className="overflow-y-auto">
            {error ? (
              <p role="alert" className="px-4 py-3 text-body-md text-destructive">
                {error}
              </p>
            ) : null}
            {!error && loading && items.length === 0 ? (
              <p className="px-4 py-6 text-center text-body-md text-ink-mute">Carregando…</p>
            ) : null}
            {!error && !loading && items.length === 0 ? (
              <p className="px-4 py-6 text-center text-body-md text-ink-mute">
                Nada pendente por aqui. Os alertas das suas tarefas, aprovações e eventos aparecem
                neste sino.
              </p>
            ) : null}
            {items.length > 0 ? (
              <ul>
                {items.map((item) => (
                  <li key={item.id} className="border-b border-hairline last:border-b-0">
                    <Link
                      href={item.href}
                      onClick={() => {
                        onOpenItem(item);
                        setOpen(false);
                        onOpenChange?.(false);
                      }}
                      className={cn(
                        'flex gap-3 px-4 py-3 hover:bg-canvas-soft focus-visible:bg-canvas-soft focus-visible:outline-none',
                        item.read && 'opacity-60'
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          'mt-1.5 size-2 shrink-0 rounded-full',
                          DOT_CLASSES[item.severity]
                        )}
                      />
                      <span className="flex min-w-0 flex-col gap-0.5">
                        <span className="text-caption text-ink-mute">
                          {item.kind}
                          <span className="sr-only">
                            {`, ${SEVERITY_TEXT[item.severity]}${item.read ? ', lida' : ', não lida'}`}
                          </span>
                        </span>
                        <span
                          className={cn(
                            'truncate text-body-md text-ink',
                            !item.read && 'font-medium'
                          )}
                          title={item.title}
                        >
                          {item.title}
                        </span>
                        <span className="tnum text-caption text-ink-secondary">{item.detail}</span>
                      </span>
                    </Link>
                    {item.actions && item.actions.length > 0 && onItemAction ? (
                      <div className="-mt-1 flex flex-wrap items-center pr-4 pb-2 pl-9">
                        {item.actions.map((action) => (
                          <Button
                            key={action.id}
                            size="sm"
                            variant="ghost"
                            aria-label={`${action.label}: ${item.title}`}
                            onClick={() => onItemAction(item, action.id)}
                          >
                            {action.label}
                          </Button>
                        ))}
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
