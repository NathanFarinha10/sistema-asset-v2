'use client';

import { useState } from 'react';

import { ROLE_LABELS, ROLE_ORDER } from '../roles';
import type { Role } from '../types/auth.types';
import { setActiveRole } from '../utils/session';

interface RoleSwitcherProps {
  activeRole: Role;
  availableRoles: Role[];
  compact?: boolean;
}

// Troca o perfil ativo de quem está logado e tem mais de uma permissão.
export function RoleSwitcher({ activeRole, availableRoles, compact = false }: RoleSwitcherProps) {
  const [open, setOpen] = useState(false);
  const ordered = ROLE_ORDER.filter((role) => availableRoles.includes(role));
  const canSwitch = ordered.length > 1;

  function handleSelect(role: Role) {
    setOpen(false);
    if (role === activeRole) return;
    setActiveRole(role);
    // Reload COMPLETO da página, não router.refresh(). O perfil muda os clientes/
    // dados que a API devolve, mas os caches em memória (listas de contatos, users,
    // configs) sobrevivem a um refresh de Server Components — e mostrariam os dados
    // do perfil anterior. O reload zera todos esses caches e busca tudo de novo já
    // com o cookie do novo perfil. Troca de perfil é rara, então o custo é aceitável.
    window.location.reload();
  }

  // Perfil único: apenas exibe o rótulo (sem troca).
  if (!canSwitch) {
    if (compact) return null;
    return (
      <p className="truncate text-xs leading-tight text-on-primary/50">{ROLE_LABELS[activeRole]}</p>
    );
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        title={compact ? `Perfil: ${ROLE_LABELS[activeRole]}` : undefined}
        className={
          compact
            ? 'flex h-8 w-8 items-center justify-center rounded-lg text-on-primary/70 transition-colors hover:bg-on-primary/10 hover:text-on-primary'
            : 'flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1 text-left text-on-primary/60 transition-colors hover:bg-on-primary/10 hover:text-on-primary'
        }
      >
        {compact ? (
          <SwitchIcon />
        ) : (
          <>
            <span className="truncate text-xs leading-tight">{ROLE_LABELS[activeRole]}</span>
            <SwitchIcon />
          </>
        )}
      </button>

      {open && (
        <>
          <button
            type="button"
            aria-hidden
            tabIndex={-1}
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-10 cursor-default"
          />
          <ul
            role="listbox"
            className="absolute bottom-full left-0 z-20 mb-2 w-48 overflow-hidden rounded-lg border border-hairline bg-canvas py-1 text-ink-secondary shadow-xl"
          >
            <li className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink-mute">
              Entrar como
            </li>
            {ordered.map((role) => (
              <li key={role}>
                <button
                  type="button"
                  role="option"
                  aria-selected={role === activeRole}
                  onClick={() => handleSelect(role)}
                  className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-canvas-soft ${
                    role === activeRole ? 'font-semibold text-primary' : 'text-ink-secondary'
                  }`}
                >
                  {ROLE_LABELS[role]}
                  {role === activeRole && <CheckIcon />}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function SwitchIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
    >
      <path d="m17 2 4 4-4 4" />
      <path d="M3 11v-1a4 4 0 0 1 4-4h14" />
      <path d="m7 22-4-4 4-4" />
      <path d="M21 13v1a4 4 0 0 1-4 4H3" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0 text-primary"
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}
